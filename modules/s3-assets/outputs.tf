output "bucket_name" {
  description = "Created assets bucket name"
  value       = aws_s3_bucket.this.id
}

output "bucket_arn" {
  description = "ARN of the assets bucket"
  value       = aws_s3_bucket.this.arn
}
