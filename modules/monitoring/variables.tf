variable "name_prefix" {
  description = "Prefix applied to monitoring resources"
  type        = string
}

variable "aws_region" {
  description = "AWS region for CloudWatch dashboard widgets"
  type        = string
}

variable "alb_arn_suffix" {
  description = "ALB ARN suffix for CloudWatch metrics"
  type        = string
}

variable "target_group_arn_suffix" {
  description = "Target group ARN suffix for CloudWatch metrics"
  type        = string
}

variable "asg_name" {
  description = "Auto Scaling Group name for CPU alarm & dashboard"
  type        = string
}

variable "log_retention_days" {
  description = "CloudWatch Log Group retention in days"
  type        = number
  default     = 14
}

variable "alarm_email" {
  description = "Optional email address to receive CloudWatch alarm notifications via SNS"
  type        = string
  default     = ""
}

variable "kms_key_arn" {
  description = "Optional KMS CMK ARN for encrypting SNS alert topic"
  type        = string
  default     = ""
}

variable "tags" {
  description = "Common tags"
  type        = map(string)
  default     = {}
}
