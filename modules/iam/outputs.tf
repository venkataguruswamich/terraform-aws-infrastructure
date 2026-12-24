output "instance_role_arn" {
  description = "ARN of the least-privilege EC2 IAM role"
  value       = aws_iam_role.ec2_app.arn
}

output "instance_profile_name" {
  description = "Name of the EC2 instance profile"
  value       = aws_iam_instance_profile.ec2_app.name
}
