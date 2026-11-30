export class InvalidPuzzleError extends Error {
  override name = 'InvalidPuzzleError';
}

export class GenerationError extends Error {
  override name = 'GenerationError';
}

export class UnsupportedVariantError extends Error {
  override name = 'UnsupportedVariantError';
}
