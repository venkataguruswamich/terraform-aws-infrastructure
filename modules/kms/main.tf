data "aws_caller_identity" "current" {}
data "aws_region" "current" {}

#checkov:skip=CKV_AWS_109:KMS key policies apply solely to this key; AWS requires resources = "*" inside key policies
#checkov:skip=CKV_AWS_111:KMS key policies apply solely to this key; AWS requires resources = "*" inside key policies
#checkov:skip=CKV_AWS_356:KMS key policies apply solely to this key; AWS requires resources = "*" inside key policies
data "aws_iam_policy_document" "kms" {
  statement {
    sid       = "EnableAccountRootManagement"
    effect    = "Allow"
    actions   = ["kms:*"]
    resources = ["*"]

    principals {
      type        = "AWS"
      identifiers = ["arn:aws:iam::${data.aws_caller_identity.current.account_id}:root"]
    }
  }

  statement {
    sid    = "AllowCloudWatchLogsEncryption"
    effect = "Allow"
    actions = [
      "kms:Encrypt*",
      "kms:Decrypt*",
      "kms:ReEncrypt*",
      "kms:GenerateDataKey*",
      "kms:Describe*"
    ]
    resources = ["*"]

    principals {
      type        = "Service"
      identifiers = ["logs.${data.aws_region.current.name}.amazonaws.com"]
    }

    condition {
      test     = "ArnLike"
      variable = "kms:EncryptionContext:aws:logs:arn"
      values   = ["arn:aws:logs:${data.aws_region.current.name}:${data.aws_caller_identity.current.account_id}:log-group:*"]
    }
  }

  statement {
    sid    = "AllowSNSEncryption"
    effect = "Allow"
    actions = [
      "kms:Decrypt",
      "kms:GenerateDataKey*"
    ]
    resources = ["*"]

    principals {
      type        = "Service"
      identifiers = ["sns.amazonaws.com"]
    }
  }
}

resource "aws_kms_key" "this" {
  description             = "CMK for ${var.name_prefix} S3 assets, CloudWatch Log Groups, and SNS alerts"
  deletion_window_in_days = var.deletion_window_in_days
  enable_key_rotation     = true
  policy                  = data.aws_iam_policy_document.kms.json
  tags                    = merge(var.tags, { Name = "${var.name_prefix}-cmk" })
}

resource "aws_kms_alias" "this" {
  name          = "alias/${var.name_prefix}-cmk"
  target_key_id = aws_kms_key.this.key_id
}
