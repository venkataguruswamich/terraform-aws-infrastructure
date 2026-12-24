output "launch_template_id" {
  description = "Launch Template ID for the application instances"
  value       = aws_launch_template.app.id
}

output "asg_name" {
  description = "Auto Scaling Group name"
  value       = aws_autoscaling_group.app.name
}
