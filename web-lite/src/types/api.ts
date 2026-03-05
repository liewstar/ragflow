export interface ApiResponse<T> {
  code: number;
  message: string;
  data: T;
}

export interface ApiListResult<T> {
  total: number;
  items: T[];
}
