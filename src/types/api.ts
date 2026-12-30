export interface ApiSuccessResponse<T = undefined> {
  success: true;
  message: string;
  data?: T;
}

export interface ApiErrorResponse<T = undefined> {
  success: false;
  message: string;
  data?: T;
  error?: {
    path?: string;
    method?: string;
    stack?: string;
  };
}
