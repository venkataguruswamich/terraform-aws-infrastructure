variable "project_name" {
  description = "Short project identifier used in resource names"
  type        = string
  default     = "tf-multitier"
}

variable "environment" {
  description = "Target environment (dev, staging, prod)"
  type        = string
  validation {
    condition     = contains(["dev", "staging", "prod"], var.environment)
    error_message = "environment must be one of: dev, staging, prod."
  }
}

variable "aws_region" {
  description = "AWS region to deploy infrastructure into"
  type        = string
  default     = "ap-south-1"
}

variable "vpc_cidr" {
  description = "CIDR block for the custom VPC"
  type        = string
  default     = "10.0.0.0/16"
}

variable "availability_zones" {
  description = "Two or more Availability Zones for multi-AZ resilience"
  type        = list(string)
  default     = ["ap-south-1a", "ap-south-1b"]
}

variable "public_subnet_cidrs" {
  description = "Public subnet CIDRs matching availability_zones"
  type        = list(string)
  default     = ["10.0.1.0/24", "10.0.2.0/24"]
}

variable "private_subnet_cidrs" {
  description = "Private subnet CIDRs matching availability_zones"
  type        = list(string)
  default     = ["10.0.10.0/24", "10.0.20.0/24"]
}

variable "enable_nat_gateway" {
  description = "Enable NAT Gateway for private subnet egress (recommended true for prod, false for low-cost dev)"
  type        = bool
  default     = false
}

variable "app_port" {
  description = "Port listened on by the application instances"
  type        = number
  default     = 8080
}

variable "allowed_ingress_cidrs" {
  description = "CIDR blocks allowed to access the Application Load Balancer"
  type        = list(string)
  default     = ["0.0.0.0/0"]
}

variable "certificate_arn" {
  description = "Optional ACM certificate ARN to enable HTTPS on the ALB"
  type        = string
  default     = ""
}

variable "instance_type" {
  description = "EC2 instance type for the Auto Scaling Group"
  type        = string
  default     = "t3.micro"
}

variable "min_size" {
  description = "Minimum instances in ASG"
  type        = number
  default     = 1
}

variable "desired_capacity" {
  description = "Desired instances in ASG"
  type        = number
  default     = 2
}

variable "max_size" {
  description = "Maximum instances in ASG"
  type        = number
  default     = 4
}

variable "assets_bucket_name" {
  description = "Optional explicit S3 bucket name for assets (leave empty to auto-generate unique name)"
  type        = string
  default     = ""
}

variable "force_destroy_buckets" {
  description = "Allow destroying non-empty asset buckets (true for dev, false for prod)"
  type        = bool
  default     = true
}

variable "log_retention_days" {
  description = "CloudWatch Log Group retention in days"
  type        = number
  default     = 14
}

variable "alarm_email" {
  description = "Optional email address for CloudWatch alarm SNS notifications"
  type        = string
  default     = ""
}

variable "extra_tags" {
  description = "Additional custom tags"
  type        = map(string)
  default     = {}
}

variable "enable_s3_endpoint" {
  description = "Create a free S3 VPC Gateway Endpoint so S3 traffic avoids NAT data fees and the public internet"
  type        = bool
  default     = true
}

variable "enable_alb_access_logs" {
  description = "Enable ALB access logs stored in a private encrypted S3 bucket (false in dev, true in prod)"
  type        = bool
  default     = false
}

variable "enable_waf" {
  description = "Associate a regional AWS WAFv2 Web ACL with the ALB (false in dev to avoid hourly WAF fees)"
  type        = bool
  default     = false
}

variable "enable_kms_cmk" {
  description = "Create a rotating KMS Customer-Managed Key for S3, CloudWatch Logs, and SNS (false in dev, true in prod)"
  type        = bool
  default     = false
}
