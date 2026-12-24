variable "name_prefix" {
  description = "Prefix applied to resource names"
  type        = string
}

variable "vpc_cidr" {
  description = "CIDR block for the custom VPC"
  type        = string
}

variable "availability_zones" {
  description = "List of Availability Zones across which subnets are created"
  type        = list(string)
}

variable "public_subnet_cidrs" {
  description = "CIDR blocks for public subnets (must match availability_zones length)"
  type        = list(string)
}

variable "private_subnet_cidrs" {
  description = "CIDR blocks for private subnets (must match availability_zones length)"
  type        = list(string)
}

variable "enable_nat_gateway" {
  description = "Create a NAT Gateway for private subnet egress (adds hourly cost; disable in low-cost dev labs)"
  type        = bool
  default     = false
}

variable "flow_logs_retention_days" {
  description = "Retention period in days for VPC Flow Logs in CloudWatch"
  type        = number
  default     = 14
}

variable "tags" {
  description = "Common tags applied to all resources"
  type        = map(string)
  default     = {}
}
