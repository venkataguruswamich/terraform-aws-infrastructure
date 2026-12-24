variable "name_prefix" {
  description = "Prefix applied to ALB resources"
  type        = string
}

variable "vpc_id" {
  description = "VPC ID where target group resides"
  type        = string
}

variable "public_subnet_ids" {
  description = "Public subnet IDs across at least two AZs"
  type        = list(string)
}

variable "alb_sg_id" {
  description = "Security group ID attached to the ALB"
  type        = string
}

variable "app_port" {
  description = "Application port on target EC2 instances"
  type        = number
  default     = 8080
}

variable "health_check_path" {
  description = "HTTP path for ALB target health checks"
  type        = string
  default     = "/health"
}

variable "certificate_arn" {
  description = "Optional ACM certificate ARN to enable HTTPS listener with HTTP->HTTPS redirect"
  type        = string
  default     = ""
}

variable "tags" {
  description = "Common tags"
  type        = map(string)
  default     = {}
}
