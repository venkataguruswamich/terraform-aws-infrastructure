variable "name_prefix" {
  description = "Prefix applied to IAM resources"
  type        = string
}

variable "assets_bucket_arn" {
  description = "ARN of the S3 assets bucket the EC2 role can read from"
  type        = string
}

variable "app_log_group_arn" {
  description = "ARN of the CloudWatch Log Group where EC2 writes application logs"
  type        = string
}

variable "tags" {
  description = "Common tags"
  type        = map(string)
  default     = {}
}
