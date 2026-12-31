module "kms" {
  count  = var.enable_kms_cmk ? 1 : 0
  source = "./modules/kms"

  name_prefix = local.name_prefix
  tags        = local.common_tags
}

locals {
  kms_key_arn = var.enable_kms_cmk ? module.kms[0].key_arn : ""
}

#checkov:skip=CKV_AWS_338:Retention is configurable via var.log_retention_days (7 days dev, 30 days prod) to control CloudWatch storage cost
resource "aws_cloudwatch_log_group" "app" {
  name              = "/aws/ec2/${local.name_prefix}-webapp"
  retention_in_days = var.log_retention_days
  kms_key_id        = local.kms_key_arn != "" ? local.kms_key_arn : null
  tags              = local.common_tags
}

module "vpc" {
  source = "./modules/vpc"

  name_prefix              = local.name_prefix
  vpc_cidr                 = var.vpc_cidr
  availability_zones       = var.availability_zones
  public_subnet_cidrs      = var.public_subnet_cidrs
  private_subnet_cidrs     = var.private_subnet_cidrs
  enable_nat_gateway       = var.enable_nat_gateway
  enable_s3_endpoint       = var.enable_s3_endpoint
  flow_logs_retention_days = var.log_retention_days
  kms_key_arn              = local.kms_key_arn
  tags                     = local.common_tags
}

module "security_groups" {
  source = "./modules/security-groups"

  name_prefix           = local.name_prefix
  vpc_id                = module.vpc.vpc_id
  app_port              = var.app_port
  allowed_ingress_cidrs = var.allowed_ingress_cidrs
  enable_https          = var.certificate_arn != ""
  tags                  = local.common_tags
}

module "s3_assets" {
  source = "./modules/s3-assets"

  bucket_name   = local.assets_bucket_name
  force_destroy = var.force_destroy_buckets
  kms_key_arn   = local.kms_key_arn
  tags          = local.common_tags
}

module "iam" {
  source = "./modules/iam"

  name_prefix       = local.name_prefix
  assets_bucket_arn = module.s3_assets.bucket_arn
  app_log_group_arn = aws_cloudwatch_log_group.app.arn
  tags              = local.common_tags
}

module "alb" {
  source = "./modules/alb"

  name_prefix               = local.name_prefix
  vpc_id                    = module.vpc.vpc_id
  public_subnet_ids         = module.vpc.public_subnet_ids
  alb_sg_id                 = module.security_groups.alb_sg_id
  app_port                  = var.app_port
  health_check_path         = "/health"
  certificate_arn           = var.certificate_arn
  enable_alb_access_logs    = var.enable_alb_access_logs
  force_destroy_logs_bucket = var.force_destroy_buckets
  enable_waf                = var.enable_waf
  tags                      = local.common_tags
}

module "compute" {
  source = "./modules/compute"

  name_prefix           = local.name_prefix
  environment           = var.environment
  subnet_ids            = local.compute_subnet_ids
  app_sg_id             = module.security_groups.app_sg_id
  instance_profile_name = module.iam.instance_profile_name
  target_group_arn      = module.alb.target_group_arn
  instance_type         = var.instance_type
  app_port              = var.app_port
  associate_public_ip   = !var.enable_nat_gateway
  min_size              = var.min_size
  desired_capacity      = var.desired_capacity
  max_size              = var.max_size
  app_log_group_name    = aws_cloudwatch_log_group.app.name
  aws_region            = var.aws_region
  assets_bucket_name    = module.s3_assets.bucket_name
  tags                  = local.common_tags
}

module "monitoring" {
  source = "./modules/monitoring"

  name_prefix             = local.name_prefix
  aws_region              = var.aws_region
  alb_arn_suffix          = module.alb.alb_arn_suffix
  target_group_arn_suffix = module.alb.target_group_arn_suffix
  asg_name                = module.compute.asg_name
  alarm_email             = var.alarm_email
  kms_key_arn             = local.kms_key_arn
  tags                    = local.common_tags
}
