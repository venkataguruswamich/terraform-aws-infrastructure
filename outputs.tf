output "vpc_id" {
  description = "Custom VPC ID"
  value       = module.vpc.vpc_id
}

output "public_subnet_ids" {
  description = "Public subnet IDs"
  value       = module.vpc.public_subnet_ids
}

output "private_subnet_ids" {
  description = "Private subnet IDs"
  value       = module.vpc.private_subnet_ids
}

output "alb_dns_name" {
  description = "Public DNS endpoint of the Application Load Balancer"
  value       = module.alb.alb_dns_name
}

output "app_url" {
  description = "URL to test the live application behind the ALB"
  value       = var.certificate_arn != "" ? "https://${module.alb.alb_dns_name}" : "http://${module.alb.alb_dns_name}"
}

output "asg_name" {
  description = "Auto Scaling Group name"
  value       = module.compute.asg_name
}

output "assets_bucket_name" {
  description = "Private S3 bucket for application assets"
  value       = module.s3_assets.bucket_name
}

output "app_log_group_name" {
  description = "CloudWatch Log Group storing EC2 application logs"
  value       = aws_cloudwatch_log_group.app.name
}

output "cloudwatch_dashboard_name" {
  description = "CloudWatch overview dashboard name"
  value       = module.monitoring.dashboard_name
}
