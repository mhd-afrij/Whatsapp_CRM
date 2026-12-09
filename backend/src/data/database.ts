export interface DatabaseRow {
  [column: string]: unknown;
}

export interface DatabaseResult<T> {
  data: T | null;
  error: { message: string; code?: string } | null;
  count?: number | null;
}

export interface DatabaseQuery
  extends PromiseLike<DatabaseResult<DatabaseRow[]>> {
  select(
    columns?: string,
    options?: { count?: string },
  ): DatabaseQuery;
  insert(values: unknown): DatabaseQuery;
  update(values: unknown): DatabaseQuery;
  upsert(
    values: unknown,
    options?: { onConflict?: string | readonly string[] },
  ): DatabaseQuery;
  delete(): DatabaseQuery;
  eq(column: string, value: unknown): DatabaseQuery;
  neq(column: string, value: unknown): DatabaseQuery;
  gt(column: string, value: unknown): DatabaseQuery;
  gte(column: string, value: unknown): DatabaseQuery;
  lt(column: string, value: unknown): DatabaseQuery;
  lte(column: string, value: unknown): DatabaseQuery;
  in(column: string, values: readonly unknown[]): DatabaseQuery;
  or(
    filters: string,
    operator?: string,
    options?: { threshold?: number },
  ): DatabaseQuery;
  textSearch(
    column: string,
    query: string,
    options?: { threshold?: number },
  ): DatabaseQuery;
  whereRaw(filter: string, values?: readonly unknown[]): DatabaseQuery;
  where(column: string, ...values: unknown[]): DatabaseQuery;
  first(): PromiseLike<DatabaseRow | null>;
  is(column: string, value: unknown): DatabaseQuery;
  order(
    column: string,
    options?: { ascending?: boolean },
  ): DatabaseQuery;
  limit(count: number): DatabaseQuery;
  single(): PromiseLike<DatabaseResult<DatabaseRow>>;
}

export interface DatabaseRepository {
  db: {
    from(table: string): DatabaseQuery;
  };
}
