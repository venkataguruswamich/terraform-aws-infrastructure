data "aws_caller_identity" "current" {}

locals {
  name_prefix = "${var.project_name}-${var.environment}"

  # In production (NAT enabled), run EC2 in private subnets.
  # In low-cost dev labs (NAT disabled), optionally run EC2 in public subnets to avoid NAT hourly charges.
  compute_subnet_ids = var.enable_nat_gateway ? module.vpc.private_subnet_ids : module.vpc.public_subnet_ids

  assets_bucket_name = var.assets_bucket_name != "" ? var.assets_bucket_name : "${local.name_prefix}-assets-${data.aws_caller_identity.current.account_id}-${var.aws_region}"

  common_tags = merge(
    {
      Project     = var.project_name
      Environment = var.environment
      ManagedBy   = "terraform"
      Owner       = "venkataguruswamich"
    },
    var.extra_tags
  )
}
