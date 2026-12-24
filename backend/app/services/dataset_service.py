from collections import Counter, defaultdict
import csv
import math
from pathlib import Path
import re
import struct
from typing import Any
from uuid import uuid4

from fastapi import HTTPException, UploadFile, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.logging import get_logger
from app.models.dataset import Dataset
from app.models.project import ResearchProject

logger = get_logger(__name__)

ALLOWED_DATASET_FORMATS = (".h5ad", ".csv", ".mtx", ".tif", ".tiff")
_CHUNK_SIZE = 1024 * 1024  # 1 MB streaming buffer to keep RAM usage low
_SAFE_FILENAME_RE = re.compile(r"[^A-Za-z0-9._-]+")


def _extract_extension(filename: str) -> str | None:
    lower = filename.strip().lower()
    for ext in ALLOWED_DATASET_FORMATS:
        if lower.endswith(ext):
            return ext
    return None


def _sanitize_filename(filename: str) -> str:
    base = Path(filename).name.strip()
    cleaned = _SAFE_FILENAME_RE.sub("_", base)
    return cleaned or "dataset_file"


_CELL_COL_HINTS = ("cell_type", "celltype", "cell_label", "cluster", "leiden", "louvain", "annotation", "lineage", "region", "domain")
_SPATIAL_COL_HINTS = ("x", "y", "pxl_row", "pxl_col", "imagecol", "imagerow", "coord", "spatial", "barcode")
_CLUSTER_PALETTE = (
    "#0E1F2F",
    "#0D9488",
    "#3B6998",
    "#2A9D8F",
    "#D97706",
    "#6366F1",
    "#DC2626",
    "#475569",
)


def _sniff_csv_delimiter(file_path: Path) -> str:
    """Detect common CSV/TSV delimiters safely from the leading sample."""
    sample = ""
    try:
        with file_path.open("r", encoding="utf-8-sig", errors="replace") as f:
            sample = f.read(4096)
        if not sample:
            return ","
        dialect = csv.Sniffer().sniff(sample, delimiters=",\t;|")
        return dialect.delimiter
    except Exception:
        first_line = sample.splitlines()[0] if sample else ""
        if "\t" in first_line and "," not in first_line:
            return "\t"
        if ";" in first_line and "," not in first_line:
            return ";"
        return ","


def _try_float(val: str) -> float | None:
    cleaned = val.strip()
    if not cleaned:
        return None
    try:
        num = float(cleaned)
        return num if math.isfinite(num) else None
    except ValueError:
        return None


def _parse_tiff_dimensions(file_path: Path) -> dict[str, Any]:
    """Extract width/height/bits from classic TIFF IFD0 without external imaging libs."""
    with file_path.open("rb") as f:
        header = f.read(8)
        if len(header) < 8:
            return {"header_verified": False, "container": "Truncated TIFF"}
        endian_bytes = header[:2]
        if endian_bytes == b"II":
            endian = "<"
        elif endian_bytes == b"MM":
            endian = ">"
        else:
            return {"header_verified": False, "container": "Unrecognized TIFF header"}

        version = struct.unpack(f"{endian}H", header[2:4])[0]
        if version == 43:  # BigTIFF
            return {"header_verified": True, "container": "BigTIFF Image"}
        if version != 42:
            return {"header_verified": False, "container": "Unrecognized TIFF version"}

        ifd_offset = struct.unpack(f"{endian}I", header[4:8])[0]
        f.seek(ifd_offset)
        count_raw = f.read(2)
        if len(count_raw) < 2:
            return {"header_verified": True, "container": "TIFF Image"}
        entry_count = min(struct.unpack(f"{endian}H", count_raw)[0], 256)

        width = None
        height = None
        bits_per_sample = None
        samples_per_pixel = None

        for _ in range(entry_count):
            entry = f.read(12)
            if len(entry) < 12:
                break
            tag, field_type, count, val_offset = struct.unpack(f"{endian}HHII", entry)
            if field_type == 3 and count == 1:  # SHORT
                value = struct.unpack(f"{endian}HH", entry[8:12])[0]
            elif field_type == 4 and count == 1:  # LONG
                value = val_offset
            else:
                value = val_offset

            if tag == 256:
                width = value
            elif tag == 257:
                height = value
            elif tag == 258 and count == 1:
                bits_per_sample = value
            elif tag == 277:
                samples_per_pixel = value

        return {
            "header_verified": True,
            "container": "TIFF Image",
            "image_info": {
                "width": width,
                "height": height,
                "bits_per_sample": bits_per_sample,
                "samples_per_pixel": samples_per_pixel,
            },
        }


def _inspect_csv_file(file_path: Path, max_rows: int) -> dict[str, Any]:
    """Stream CSV/TSV header and sample rows cleanly without reading huge files into RAM."""
    delimiter = _sniff_csv_delimiter(file_path)
    with file_path.open("r", encoding="utf-8-sig", errors="replace", newline="") as f:
        reader = csv.reader(f, delimiter=delimiter)
        columns = [col.strip() for col in (next(reader, []))]
        col_count = len(columns)

        cell_col_indices = [
            idx
            for idx, col in enumerate(columns)
            if any(hint in col.lower() for hint in _CELL_COL_HINTS)
        ]
        spatial_columns = [
            col
            for col in columns
            if any(hint in col.lower() for hint in _SPATIAL_COL_HINTS)
        ]

        rows: list[list[str]] = []
        detected_cell_types: list[str] = []
        seen_cells: set[str] = set()
        total_rows = 0
        max_scan = 50_000
        truncated_line_count = False

        for row in reader:
            total_rows += 1
            if len(rows) < max_rows:
                rows.append([cell[:120] for cell in row[:20]])
            if total_rows <= 500:
                for c_idx in cell_col_indices:
                    if c_idx < len(row):
                        val = row[c_idx].strip()
                        if val and val.lower() not in ("na", "nan", "none") and val not in seen_cells:
                            seen_cells.add(val)
                            if len(detected_cell_types) < 20:
                                detected_cell_types.append(val)
            if total_rows >= max_scan:
                truncated_line_count = True
                break

    return {
        "header_verified": col_count > 0,
        "column_count": col_count,
        "columns": columns[:30],
        "sample_columns": columns[:8],
        "rows": rows,
        "sampled_data_rows": len(rows),
        "total_rows": total_rows,
        "total_rows_truncated": truncated_line_count,
        "spatial_columns": spatial_columns[:10],
        "detected_cell_types": detected_cell_types,
        "summary_note": (
            f"Parsed {col_count} column(s) and {total_rows}"
            f"{'+' if truncated_line_count else ''} data row(s) from CSV."
        ),
    }


def _inspect_mtx_file(file_path: Path, max_rows: int) -> dict[str, Any]:
    """Stream MatrixMarket header, dimensions, and leading sparse coordinate entries."""
    with file_path.open("r", encoding="utf-8", errors="replace") as f:
        banner = f.readline().strip()
        dimensions = None
        rows: list[list[str]] = []
        for _ in range(100):
            line = f.readline()
            if not line:
                break
            stripped = line.strip()
            if not stripped or stripped.startswith("%"):
                continue
            parts = stripped.split()
            if dimensions is None and len(parts) >= 3 and all(p.isdigit() for p in parts[:3]):
                dimensions = {
                    "rows": int(parts[0]),
                    "columns": int(parts[1]),
                    "entries": int(parts[2]),
                }
                continue
            if len(parts) >= 2 and len(rows) < max_rows:
                rows.append(parts[:3])
            if len(rows) >= max_rows:
                break

    return {
        "header_verified": "MatrixMarket" in banner or dimensions is not None,
        "banner": banner[:100],
        "dimensions": dimensions,
        "columns": ["Row Index", "Column Index", "Value"] if rows else [],
        "rows": rows,
        "sampled_data_rows": len(rows),
        "summary_note": (
            f"MatrixMarket sparse matrix ({dimensions['rows']} × {dimensions['columns']}, "
            f"{dimensions['entries']} nonzero entries)."
            if dimensions
            else "MatrixMarket header inspected."
        ),
    }


def _inspect_uploaded_file(
    file_path: Path,
    extension: str,
    *,
    max_rows: int = 20,
) -> dict[str, Any]:
    """
    Lightweight, streaming header & sample-content reader without loading large datasets into RAM.
    """
    try:
        if extension == ".csv":
            return _inspect_csv_file(file_path, max_rows=max_rows)
        if extension == ".mtx":
            return _inspect_mtx_file(file_path, max_rows=max_rows)
        if extension == ".h5ad":
            with file_path.open("rb") as f:
                magic = f.read(8)
            is_hdf5 = magic == b"\x89HDF\r\n\x1a\n"
            file_bytes = file_path.stat().st_size
            return {
                "header_verified": is_hdf5,
                "container": "HDF5" if is_hdf5 else "Custom/Text Preview",
                "summary_note": (
                    f"Verified HDF5 container signature ({file_bytes} bytes). Dense matrix "
                    "arrays are kept on disk to preserve laptop memory."
                    if is_hdf5
                    else "File stored cleanly; standard HDF5 binary signature not present."
                ),
            }
        if extension in (".tif", ".tiff"):
            info = _parse_tiff_dimensions(file_path)
            img = info.get("image_info") or {}
            dims_note = (
                f"TIFF image {img['width']} × {img['height']} px."
                if img.get("width") and img.get("height")
                else str(info.get("container", "TIFF metadata read."))
            )
            info["summary_note"] = dims_note
            return info
    except OSError as exc:
        logger.warning("Could not inspect uploaded file %s: %s", file_path.name, exc)

    return {"header_verified": False, "summary_note": "Unable to read file contents."}


def _resolve_dataset_disk_path(dataset: Dataset, settings: Settings) -> Path | None:
    """Resolve and verify dataset storage_path resides strictly within UPLOAD_DIR."""
    if not dataset.storage_path:
        return None
    try:
        upload_root = Path(settings.UPLOAD_DIR).resolve()
        candidate = Path(dataset.storage_path).resolve()
        if upload_root not in candidate.parents or not candidate.is_file():
            return None
        return candidate
    except OSError:
        return None


def read_dataset_preview(
    dataset: Dataset,
    *,
    settings: Settings,
    max_rows: int = 20,
) -> tuple[bool, dict[str, Any]]:
    """
    Safely read sample rows, dimensions, or image metadata from an uploaded dataset on disk.
    Never exposes raw internal filesystem paths to API clients.
    """
    if not dataset.storage_path:
        return False, {"header_verified": False, "summary_note": "No stored file associated with this record."}

    candidate = _resolve_dataset_disk_path(dataset, settings)
    if candidate is None:
        return False, {
            "header_verified": False,
            "summary_note": "Dataset file is not present on local storage.",
        }

    preview = _inspect_uploaded_file(candidate, dataset.file_format, max_rows=max_rows)
    return True, preview


def _find_coord_index(columns: list[str], candidates: tuple[str, ...]) -> int | None:
    lower_cols = [c.lower().strip() for c in columns]
    for exact in candidates:
        if exact in lower_cols:
            return lower_cols.index(exact)
    for idx, col in enumerate(lower_cols):
        if any(col.endswith(f"_{c}") or col.startswith(f"{c}_") for c in candidates):
            return idx
    return None


def _analyze_csv_dataset(file_path: Path) -> dict[str, Any]:
    """Stream-process a CSV/TSV spatial dataset into real gene, cluster, and coordinate summaries."""
    delimiter = _sniff_csv_delimiter(file_path)
    with file_path.open("r", encoding="utf-8-sig", errors="replace", newline="") as f:
        reader = csv.reader(f, delimiter=delimiter)
        columns = [col.strip() for col in next(reader, [])]
        if not columns:
            return {"processed": False, "summary_note": "CSV header row is empty."}

        x_idx = _find_coord_index(columns, ("x", "coord_x", "spatial_x", "pxl_col", "imagecol"))
        y_idx = _find_coord_index(columns, ("y", "coord_y", "spatial_y", "pxl_row", "imagerow"))
        label_idx = next(
            (
                i
                for i, c in enumerate(columns)
                if any(h in c.lower() for h in _CELL_COL_HINTS)
            ),
            None,
        )

        excluded_indices = {
            idx for idx in (x_idx, y_idx, label_idx) if idx is not None
        }
        for i, col in enumerate(columns):
            if any(k in col.lower() for k in ("barcode", "spot_id", "cell_id", "unnamed", "index")):
                excluded_indices.add(i)

        sample_rows: list[list[str]] = []
        max_scan = 20_000
        numeric_hits: Counter[int] = Counter()
        for row in reader:
            sample_rows.append(row)
            if len(sample_rows) <= 40:
                for idx in range(min(len(columns), len(row))):
                    if idx not in excluded_indices and _try_float(row[idx]) is not None:
                        numeric_hits[idx] += 1
            if len(sample_rows) >= max_scan:
                break

        gene_indices = [
            idx
            for idx, hits in numeric_hits.most_common(24)
            if hits >= max(1, min(3, len(sample_rows)))
        ]
        gene_names = [columns[idx] for idx in gene_indices]

        cluster_counts: Counter[str] = Counter()
        gene_sum: dict[int, float] = defaultdict(float)
        gene_nonzero: dict[int, int] = defaultdict(int)
        gene_min: dict[int, float] = {}
        gene_max: dict[int, float] = {}
        gene_vals: dict[int, list[float]] = defaultdict(list)

        cluster_gene_sum: dict[str, dict[int, float]] = defaultdict(lambda: defaultdict(float))
        cluster_gene_n: dict[str, int] = defaultdict(int)

        raw_points: list[tuple[str, float, float, str, dict[str, float]]] = []
        heat_genes = gene_indices[:10]
        total_rows = len(sample_rows)
        val_stride = max(1, total_rows // 350)
        pt_stride = max(1, total_rows // 900)

        for r_idx, row in enumerate(sample_rows):
            label = (
                row[label_idx].strip()
                if label_idx is not None and label_idx < len(row) and row[label_idx].strip()
                else "Observed Spots"
            )
            cluster_counts[label] += 1
            cluster_gene_n[label] += 1

            for g_idx in gene_indices:
                num = _try_float(row[g_idx]) if g_idx < len(row) else None
                if num is None:
                    continue
                gene_sum[g_idx] += num
                if num > 0:
                    gene_nonzero[g_idx] += 1
                if g_idx not in gene_min or num < gene_min[g_idx]:
                    gene_min[g_idx] = num
                if g_idx not in gene_max or num > gene_max[g_idx]:
                    gene_max[g_idx] = num
                if r_idx % val_stride == 0 and len(gene_vals[g_idx]) < 350:
                    gene_vals[g_idx].append(round(num, 4))
                cluster_gene_sum[label][g_idx] += num

            if x_idx is not None and y_idx is not None and r_idx % pt_stride == 0 and len(raw_points) < 900:
                xv = _try_float(row[x_idx]) if x_idx < len(row) else None
                yv = _try_float(row[y_idx]) if y_idx < len(row) else None
                if xv is not None and yv is not None:
                    expr_map = {
                        columns[hg]: round(_try_float(row[hg]) or 0.0, 3)
                        for hg in heat_genes
                        if hg < len(row)
                    }
                    raw_points.append((label, xv, yv, row[0] if row else f"Row {r_idx + 1}", expr_map))

        top_clusters = cluster_counts.most_common(8)
        cluster_color_map = {
            name: _CLUSTER_PALETTE[idx % len(_CLUSTER_PALETTE)]
            for idx, (name, _) in enumerate(top_clusters)
        }

        clusters_payload = [
            {
                "name": name,
                "count": cnt,
                "percentage": round((cnt / total_rows) * 100.0, 2) if total_rows else 0.0,
                "color": cluster_color_map[name],
            }
            for name, cnt in top_clusters
        ]

        genes_payload = [
            {
                "symbol": columns[g_idx],
                "mean_value": round(gene_sum[g_idx] / max(1, total_rows), 4),
                "expressing_pct": round((gene_nonzero[g_idx] / max(1, total_rows)) * 100.0, 1),
                "min_val": round(gene_min.get(g_idx, 0.0), 4),
                "max_val": round(gene_max.get(g_idx, 0.0), 4),
                "distribution": gene_vals[g_idx],
            }
            for g_idx in gene_indices
        ]

        heat_clusters = [c["name"] for c in clusters_payload]
        z_matrix: list[list[float]] = []
        for g_idx in heat_genes:
            means = [
                cluster_gene_sum[cl][g_idx] / max(1, cluster_gene_n[cl])
                for cl in heat_clusters
            ]
            avg = sum(means) / max(1, len(means))
            var = sum((m - avg) ** 2 for m in means) / max(1, len(means))
            std = math.sqrt(var) if var > 1e-9 else 1.0
            z_matrix.append([round((m - avg) / std, 3) for m in means])

        grouped_pts: dict[str, dict[str, Any]] = {}
        for label, xv, yv, spot_lbl, expr_map in raw_points:
            group_name = label if label in cluster_color_map else top_clusters[0][0]
            if group_name not in grouped_pts:
                grouped_pts[group_name] = {
                    "name": group_name,
                    "color": cluster_color_map.get(group_name, "#0D9488"),
                    "x": [],
                    "y": [],
                    "text": [],
                    "expr": {columns[hg]: [] for hg in heat_genes},
                }
            grouped_pts[group_name]["x"].append(round(xv, 3))
            grouped_pts[group_name]["y"].append(round(yv, 3))
            grouped_pts[group_name]["text"].append(
                f"{group_name}<br>{spot_lbl} ({xv:.1f}, {yv:.1f})"
            )
            for hg in heat_genes:
                col_name = columns[hg]
                grouped_pts[group_name]["expr"][col_name].append(expr_map.get(col_name, 0.0))

        co_occurrence: list[dict[str, Any]] = []
        cluster_centroids: dict[str, tuple[float, float]] = {}
        for name, grp in grouped_pts.items():
            if grp["x"]:
                cluster_centroids[name] = (
                    sum(grp["x"]) / len(grp["x"]),
                    sum(grp["y"]) / len(grp["y"]),
                )
        names = list(cluster_centroids.keys())
        if len(names) >= 2:
            dists = []
            for i in range(len(names)):
                for j in range(i + 1, len(names)):
                    dx = cluster_centroids[names[i]][0] - cluster_centroids[names[j]][0]
                    dy = cluster_centroids[names[i]][1] - cluster_centroids[names[j]][1]
                    dists.append((names[i], names[j], math.hypot(dx, dy)))
            avg_d = sum(d[2] for d in dists) / max(1, len(dists))
            for a, b, dist in sorted(dists, key=lambda t: t[2])[:6]:
                rel = round((avg_d - dist) / max(avg_d, 1e-6), 2)
                co_occurrence.append(
                    {
                        "pair": f"{a} <-> {b}",
                        "z_score": f"{'+' if rel >= 0 else ''}{rel:.2f}",
                        "interaction": "Co-localized" if rel > 0.1 else ("Segregated" if rel < -0.1 else "Neutral"),
                    }
                )

        return {
            "processed": True,
            "is_tabular": True,
            "analyzed_rows": total_rows,
            "analyzed_genes_count": len(gene_names),
            "spatial_coordinates_found": len(raw_points) > 0,
            "cell_label_column": columns[label_idx] if label_idx is not None else None,
            "genes": genes_payload,
            "clusters": clusters_payload,
            "heatmap": {
                "clusters": heat_clusters,
                "genes": [columns[g] for g in heat_genes],
                "z_matrix": z_matrix,
            },
            "spatial_points": list(grouped_pts.values()),
            "co_occurrence": co_occurrence,
            "summary_note": (
                f"Processed {total_rows} spots across {len(gene_names)} numeric feature(s) and "
                f"{len(clusters_payload)} cluster group(s)."
            ),
        }


def analyze_dataset_file(
    db: Session,
    *,
    dataset: Dataset,
    settings: Settings,
) -> dict[str, Any]:
    """
    Execute lightweight, memory-bounded analysis directly on an uploaded dataset on disk,
    and update processing_status to Processed upon successful inspection.
    """
    candidate = _resolve_dataset_disk_path(dataset, settings)
    if candidate is None:
        return {
            "processed": False,
            "is_tabular": False,
            "analyzed_rows": 0,
            "analyzed_genes_count": 0,
            "spatial_coordinates_found": False,
            "genes": [],
            "clusters": [],
            "spatial_points": [],
            "co_occurrence": [],
            "summary_note": "Dataset file not found on disk storage.",
        }

    ext = dataset.file_format.lower()
    if ext == ".csv":
        result = _analyze_csv_dataset(candidate)
    elif ext == ".mtx":
        mtx = _inspect_mtx_file(candidate, max_rows=250)
        dims = mtx.get("dimensions") or {}
        vals = [_try_float(r[2]) for r in (mtx.get("rows") or []) if len(r) >= 3]
        clean_vals = [v for v in vals if v is not None]
        rows_n = int(dims.get("rows") or 0)
        cols_n = int(dims.get("columns") or 0)
        entries_n = int(dims.get("entries") or 0)
        sparsity = (
            round((1.0 - (entries_n / max(1, rows_n * cols_n))) * 100.0, 2)
            if rows_n and cols_n
            else 0.0
        )
        result = {
            "processed": bool(mtx.get("header_verified")),
            "is_tabular": False,
            "analyzed_rows": rows_n,
            "analyzed_genes_count": cols_n,
            "spatial_coordinates_found": False,
            "genes": (
                [
                    {
                        "symbol": "Nonzero Matrix Entries",
                        "mean_value": round(sum(clean_vals) / max(1, len(clean_vals)), 3) if clean_vals else 0.0,
                        "expressing_pct": round(100.0 - sparsity, 2),
                        "min_val": min(clean_vals) if clean_vals else 0.0,
                        "max_val": max(clean_vals) if clean_vals else 0.0,
                        "distribution": clean_vals,
                    }
                ]
                if clean_vals
                else []
            ),
            "clusters": [
                {
                    "name": "MatrixMarket Nonzero Counts",
                    "count": entries_n,
                    "percentage": round(100.0 - sparsity, 2),
                    "color": "#0D9488",
                }
            ],
            "spatial_points": [],
            "co_occurrence": [],
            "dimensions": dims,
            "summary_note": f"Processed MatrixMarket sparse matrix ({rows_n} x {cols_n}, {sparsity}% sparse).",
        }
    else:
        meta = _inspect_uploaded_file(candidate, ext, max_rows=20)
        result = {
            "processed": bool(meta.get("header_verified")),
            "is_tabular": False,
            "analyzed_rows": 0,
            "analyzed_genes_count": 0,
            "spatial_coordinates_found": False,
            "genes": [],
            "clusters": [],
            "spatial_points": [],
            "co_occurrence": [],
            "container": meta.get("container"),
            "image_info": meta.get("image_info"),
            "summary_note": str(meta.get("summary_note") or "Binary dataset container inspected."),
        }

    if result.get("processed") and dataset.processing_status != "Processed":
        dataset.processing_status = "Processed"
        db.add(dataset)
        db.commit()
        db.refresh(dataset)

    return result


def list_datasets(
    db: Session,
    *,
    user_id: int,
    project_id: int | None = None,
    file_format: str | None = None,
    processing_status: str | None = None,
    skip: int = 0,
    limit: int = 50,
) -> tuple[list[Dataset], int]:
    """Return paginated dataset metadata belonging to projects owned by the user."""
    conditions = [ResearchProject.user_id == user_id]

    if project_id is not None:
        conditions.append(Dataset.project_id == project_id)
    if file_format:
        conditions.append(Dataset.file_format == file_format)
    if processing_status:
        conditions.append(Dataset.processing_status == processing_status)

    total_stmt = (
        select(func.count(Dataset.id))
        .join(ResearchProject, Dataset.project_id == ResearchProject.id)
        .where(*conditions)
    )
    total = int(db.scalar(total_stmt) or 0)

    items_stmt = (
        select(Dataset)
        .join(ResearchProject, Dataset.project_id == ResearchProject.id)
        .where(*conditions)
        .order_by(Dataset.created_at.desc(), Dataset.id.desc())
        .offset(skip)
        .limit(limit)
    )
    items = list(db.scalars(items_stmt).all())
    return items, total


def get_dataset_by_id(
    db: Session,
    *,
    dataset_id: int,
    user_id: int,
) -> Dataset | None:
    """Fetch a single dataset record scoped to the owning user's project."""
    stmt = (
        select(Dataset)
        .join(ResearchProject, Dataset.project_id == ResearchProject.id)
        .where(
            Dataset.id == dataset_id,
            ResearchProject.user_id == user_id,
        )
    )
    return db.scalar(stmt)


async def upload_dataset(
    db: Session,
    *,
    user_id: int,
    project_id: int,
    file: UploadFile,
    tissue_type: str,
    organism: str,
    settings: Settings,
) -> tuple[Dataset, dict[str, Any]]:
    """
    Stream a dataset upload to local disk without loading the full file into RAM,
    inspect its lightweight header, and persist metadata in SQLite.
    """
    project = db.scalar(
        select(ResearchProject).where(
            ResearchProject.id == project_id,
            ResearchProject.user_id == user_id,
        )
    )
    if project is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Research project {project_id} was not found.",
        )

    original_name = _sanitize_filename(file.filename or "")
    extension = _extract_extension(original_name)
    if extension is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported file format. Allowed formats: {', '.join(ALLOWED_DATASET_FORMATS)}.",
        )

    upload_root = Path(settings.UPLOAD_DIR).resolve()
    project_dir = (upload_root / f"project_{project.id}").resolve()
    project_dir.mkdir(parents=True, exist_ok=True)

    stored_name = f"{uuid4().hex[:12]}_{original_name}"
    target_path = (project_dir / stored_name).resolve()
    if upload_root not in target_path.parents:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid target storage path.",
        )

    total_bytes = 0
    try:
        with target_path.open("wb") as out_file:
            while chunk := await file.read(_CHUNK_SIZE):
                total_bytes += len(chunk)
                if total_bytes > settings.MAX_UPLOAD_BYTES:
                    max_gb = settings.MAX_UPLOAD_BYTES / (1024 ** 3)
                    limit_label = (
                        f"{max_gb:.1f} GB"
                        if max_gb >= 1.0
                        else f"{settings.MAX_UPLOAD_BYTES} bytes"
                    )
                    raise HTTPException(
                        status_code=status.HTTP_413_CONTENT_TOO_LARGE
                        if hasattr(status, "HTTP_413_CONTENT_TOO_LARGE")
                        else status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                        detail=f"File exceeds maximum allowed upload size ({limit_label}).",
                    )
                out_file.write(chunk)
    except HTTPException:
        target_path.unlink(missing_ok=True)
        raise
    except OSError as exc:
        target_path.unlink(missing_ok=True)
        logger.error("Failed writing uploaded dataset: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to store uploaded file.",
        ) from exc
    finally:
        await file.close()

    if total_bytes == 0:
        target_path.unlink(missing_ok=True)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file is empty.",
        )

    inspection = _inspect_uploaded_file(target_path, extension, max_rows=10)
    resolved_tissue = tissue_type.strip() or project.tissue_type
    resolved_organism = organism.strip() or project.organism
    processing_status = "Processed" if inspection.get("header_verified") else "Queued"

    dataset = Dataset(
        project_id=project.id,
        dataset_name=original_name,
        file_format=extension,
        file_size=total_bytes,
        storage_path=str(target_path),
        tissue_type=resolved_tissue,
        organism=resolved_organism,
        processing_status=processing_status,
    )
    db.add(dataset)
    db.commit()
    db.refresh(dataset)

    return dataset, inspection


def delete_dataset(
    db: Session,
    *,
    dataset: Dataset,
    settings: Settings,
) -> None:
    """Delete dataset metadata from SQLite and remove its local stored file safely."""
    stored = dataset.storage_path
    db.delete(dataset)
    db.commit()

    if not stored:
        return

    try:
        upload_root = Path(settings.UPLOAD_DIR).resolve()
        candidate = Path(stored).resolve()
        if upload_root in candidate.parents and candidate.is_file():
            candidate.unlink(missing_ok=True)
    except OSError as exc:
        logger.warning("Failed to remove dataset file on disk: %s", exc)
