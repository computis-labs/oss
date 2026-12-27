export const lookup = <V>(
  table: Readonly<Record<string, V>>,
  key: string
): V | undefined => {
  if (Object.hasOwn(table, key)) {
    return table[key];
  }

  return undefined;
};

export const whenDefined = <T, U extends object>(
  value: T,
  factory: (value: NonNullable<T>) => U
): U | undefined => {
  if (value === undefined || value === null) {
    return undefined;
  }

  return factory(value);
};
