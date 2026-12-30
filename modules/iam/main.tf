data "aws_iam_policy_document" "ec2_trust" {
  statement {
    effect  = "Allow"
    actions = ["sts:AssumeRole"]

    principals {
      type        = "Service"
      identifiers = ["ec2.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "ec2_app" {
  name               = "${var.name_prefix}-ec2-app-role"
  assume_role_policy = data.aws_iam_policy_document.ec2_trust.json
  tags               = var.tags
}

# Enables secure shell access via AWS SSM Session Manager without opening port 22
resource "aws_iam_role_policy_attachment" "ssm_core" {
  role       = aws_iam_role.ec2_app.name
  policy_arn = "arn:aws:iam::aws:policy/AmazonSSMManagedInstanceCore"
}

data "aws_iam_policy_document" "app_least_privilege" {
  statement {
    sid    = "ReadAssetsBucketOnly"
    effect = "Allow"
    actions = [
      "s3:GetObject",
      "s3:ListBucket"
    ]
    resources = [
      var.assets_bucket_arn,
      "${var.assets_bucket_arn}/*"
    ]
  }

  statement {
    sid    = "WriteAppCloudWatchLogs"
    effect = "Allow"
    actions = [
      "logs:CreateLogStream",
      "logs:PutLogEvents",
      "logs:DescribeLogStreams"
    ]
    resources = ["${var.app_log_group_arn}:*"]
  }

  # AWS Cost Explorer actions do not support resource-level permissions
  statement {
    sid    = "ReadCostExplorerMetrics"
    effect = "Allow"
    actions = [
      "ce:GetCostAndUsage",
      "ce:GetCostForecast"
    ]
    resources = ["*"]
  }
}

resource "aws_iam_role_policy" "app_least_privilege" {
  name   = "${var.name_prefix}-ec2-least-privilege"
  role   = aws_iam_role.ec2_app.id
  policy = data.aws_iam_policy_document.app_least_privilege.json
}

resource "aws_iam_instance_profile" "ec2_app" {
  name = "${var.name_prefix}-ec2-app-profile"
  role = aws_iam_role.ec2_app.name
  tags = var.tags
}
