variable "name_prefix" {
  description = "Prefix applied to KMS key alias and tags"
  type        = string
}

variable "deletion_window_in_days" {
  description = "Waiting period in days before KMS key deletion (7-30)"
  type        = number
  default     = 10
}

variable "tags" {
  description = "Common tags"
  type        = map(string)
  default     = {}
}
