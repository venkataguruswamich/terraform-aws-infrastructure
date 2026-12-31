variable "name_prefix" {
  description = "Prefix applied to compute resources"
  type        = string
}

variable "environment" {
  description = "Deployment environment (dev, staging, prod)"
  type        = string
}

variable "subnet_ids" {
  description = "Subnet IDs for EC2 Auto Scaling Group instances"
  type        = list(string)
}

variable "app_sg_id" {
  description = "Security group ID attached to EC2 instances"
  type        = string
}

variable "instance_profile_name" {
  description = "IAM instance profile name for EC2 instances"
  type        = string
}

variable "target_group_arn" {
  description = "ALB target group ARN to attach to the Auto Scaling Group"
  type        = string
}

variable "instance_type" {
  description = "EC2 instance type"
  type        = string
  default     = "t3.micro"
}

variable "app_port" {
  description = "Application listening port"
  type        = number
  default     = 8080
}

variable "associate_public_ip" {
  description = "Whether EC2 instances receive a public IP (only for low-cost dev labs without NAT)"
  type        = bool
  default     = false
}

variable "min_size" {
  description = "Minimum ASG instances"
  type        = number
  default     = 1
}

variable "desired_capacity" {
  description = "Desired ASG instances"
  type        = number
  default     = 2
}

variable "max_size" {
  description = "Maximum ASG instances"
  type        = number
  default     = 4
}

variable "app_log_group_name" {
  description = "CloudWatch Log Group name for application logs"
  type        = string
}

variable "aws_region" {
  description = "AWS region for CloudWatch Agent configuration"
  type        = string
}

variable "assets_bucket_name" {
  description = "Private S3 bucket hosting the cloude-ops release bundle (releases/cloude-ops-latest.tar.gz)"
  type        = string
  default     = ""
}

variable "app_bundle_key" {
  description = "S3 object key for the cloude-ops release tarball"
  type        = string
  default     = "releases/cloude-ops-latest.tar.gz"
}

variable "tags" {
  description = "Common tags"
  type        = map(string)
  default     = {}
}
