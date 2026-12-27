export const whenDefined = <T, U extends object>(
  value: T,
  factory: (value: NonNullable<T>) => U
): U | undefined => {
  if (value === undefined || value === null) {
    return undefined;
  }

  return factory(value);
};
