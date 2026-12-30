#checkov:skip=CKV2_AWS_5:Attached cross-module to aws_lb.this in modules/alb
resource "aws_security_group" "alb" {
  name        = "${var.name_prefix}-alb-sg"
  description = "Least-privilege ingress for the public Application Load Balancer"
  vpc_id      = var.vpc_id

  tags = merge(var.tags, { Name = "${var.name_prefix}-alb-sg" })
}

#checkov:skip=CKV_AWS_260:Port 80 is required for HTTP->HTTPS 301 redirect and initial HTTP testing; restrict via allowed_ingress_cidrs
resource "aws_vpc_security_group_ingress_rule" "alb_http" {
  for_each          = toset(var.allowed_ingress_cidrs)
  security_group_id = aws_security_group.alb.id
  description       = "Allow HTTP traffic from approved CIDRs"
  cidr_ipv4         = each.value
  from_port         = 80
  to_port           = 80
  ip_protocol       = "tcp"
}

resource "aws_vpc_security_group_ingress_rule" "alb_https" {
  for_each          = var.enable_https ? toset(var.allowed_ingress_cidrs) : toset([])
  security_group_id = aws_security_group.alb.id
  description       = "Allow HTTPS traffic from approved CIDRs"
  cidr_ipv4         = each.value
  from_port         = 443
  to_port           = 443
  ip_protocol       = "tcp"
}

resource "aws_vpc_security_group_egress_rule" "alb_to_app" {
  security_group_id            = aws_security_group.alb.id
  description                  = "Forward traffic only to the application security group"
  referenced_security_group_id = aws_security_group.app.id
  from_port                    = var.app_port
  to_port                      = var.app_port
  ip_protocol                  = "tcp"
}

#checkov:skip=CKV2_AWS_5:Attached cross-module to aws_launch_template.app network_interfaces in modules/compute
resource "aws_security_group" "app" {
  name        = "${var.name_prefix}-app-sg"
  description = "Least-privilege security group for app EC2 instances (no public SSH; use SSM)"
  vpc_id      = var.vpc_id

  tags = merge(var.tags, { Name = "${var.name_prefix}-app-sg" })
}

resource "aws_vpc_security_group_ingress_rule" "app_from_alb" {
  security_group_id            = aws_security_group.app.id
  description                  = "Accept application port traffic ONLY from the ALB"
  referenced_security_group_id = aws_security_group.alb.id
  from_port                    = var.app_port
  to_port                      = var.app_port
  ip_protocol                  = "tcp"
}

resource "aws_vpc_security_group_egress_rule" "app_https_out" {
  security_group_id = aws_security_group.app.id
  description       = "Outbound HTTPS for OS updates, SSM, CloudWatch, and S3"
  cidr_ipv4         = "0.0.0.0/0"
  from_port         = 443
  to_port           = 443
  ip_protocol       = "tcp"
}
