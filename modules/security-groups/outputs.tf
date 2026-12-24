output "alb_sg_id" {
  description = "Security group ID attached to the ALB"
  value       = aws_security_group.alb.id
}

output "app_sg_id" {
  description = "Security group ID attached to application EC2 instances"
  value       = aws_security_group.app.id
}
