import type { DatasetFormat } from '@/types';

export const ALLOWED_DATASET_FORMATS: DatasetFormat[] = ['.h5ad', '.csv', '.mtx', '.tif', '.tiff'];
export const MAX_DATASET_FILE_BYTES = 5 * 1024 * 1024 * 1024; // 5 GB

export interface FileValidationResult {
  valid: boolean;
  extension: DatasetFormat | null;
  error?: string;
}

export function validateDatasetFile(file: File): FileValidationResult {
  const lower = file.name.toLowerCase();
  const matched = ALLOWED_DATASET_FORMATS.find((ext) => lower.endsWith(ext)) ?? null;

  if (!matched) {
    return {
      valid: false,
      extension: null,
      error: `Unsupported format. Please select ${ALLOWED_DATASET_FORMATS.join(', ')}.`,
    };
  }

  if (file.size === 0) {
    return {
      valid: false,
      extension: matched,
      error: 'The selected file is empty. Please choose a valid dataset file.',
    };
  }

  if (file.size > MAX_DATASET_FILE_BYTES) {
    return {
      valid: false,
      extension: matched,
      error: 'File exceeds the 5 GB maximum preview limit.',
    };
  }

  return { valid: true, extension: matched };
}
