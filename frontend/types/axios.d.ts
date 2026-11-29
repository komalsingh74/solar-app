import "axios";

declare module "axios" {
  export interface AxiosRequestConfig {
    suppressGlobalErrorToast?: boolean;
  }
}
