export interface ApiSuccessResponse<T = undefined> {
  success: true;
  message: string;
  data?: T;
}

export interface ApiErrorResponse {
  success: false;
  message: string;
  error?: {
    path?: string;
    method?: string;
    stack?: string;
  };
}
