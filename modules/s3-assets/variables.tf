variable "bucket_name" {
  description = "Globally unique S3 bucket name for application assets"
  type        = string
}

variable "force_destroy" {
  description = "Allow terraform destroy to delete non-empty bucket (true for dev labs, false for prod)"
  type        = bool
  default     = false
}

variable "tags" {
  description = "Common tags"
  type        = map(string)
  default     = {}
}
