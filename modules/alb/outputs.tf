output "alb_arn" {
  description = "ARN of the Application Load Balancer"
  value       = aws_lb.this.arn
}

output "alb_arn_suffix" {
  description = "ARN suffix used for CloudWatch ALB metrics"
  value       = aws_lb.this.arn_suffix
}

output "alb_dns_name" {
  description = "Public DNS name of the Application Load Balancer"
  value       = aws_lb.this.dns_name
}

output "target_group_arn" {
  description = "ARN of the ALB target group"
  value       = aws_lb_target_group.app.arn
}

output "target_group_arn_suffix" {
  description = "ARN suffix used for CloudWatch Target Group metrics"
  value       = aws_lb_target_group.app.arn_suffix
}

output "access_logs_bucket_name" {
  description = "S3 bucket storing ALB access logs (empty string if disabled)"
  value       = var.enable_alb_access_logs ? aws_s3_bucket.access_logs[0].id : ""
}

output "waf_web_acl_arn" {
  description = "ARN of the optional AWS WAFv2 Web ACL (empty string if disabled)"
  value       = var.enable_waf ? aws_wafv2_web_acl.alb[0].arn : ""
}
