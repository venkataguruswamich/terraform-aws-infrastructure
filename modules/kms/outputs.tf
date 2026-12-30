output "key_arn" {
  description = "ARN of the Customer-Managed KMS Key"
  value       = aws_kms_key.this.arn
}

output "key_id" {
  description = "ID of the Customer-Managed KMS Key"
  value       = aws_kms_key.this.key_id
}

output "alias_name" {
  description = "Alias name of the Customer-Managed KMS Key"
  value       = aws_kms_alias.this.name
}
