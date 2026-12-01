# =============================================================
# CloudWatch Log Groups para Container Insights
# =============================================================

resource "aws_cloudwatch_log_group" "eks_cluster" {
  name              = "/aws/eks/${var.cluster_name}/cluster"
  retention_in_days = 7

  tags = {
    Name = "${var.cluster_name}-cluster-logs"
  }
}

resource "aws_cloudwatch_log_group" "app_logs" {
  name              = "/aws/eks/${var.cluster_name}/andes-prod"
  retention_in_days = 7

  tags = {
    Name = "${var.cluster_name}-app-logs"
  }
}

resource "aws_cloudwatch_log_group" "fluent_bit" {
  name              = "/aws/eks/${var.cluster_name}/fluent-bit"
  retention_in_days = 7

  tags = {
    Name = "${var.cluster_name}-fluent-bit-logs"
  }
}

# =============================================================
# Habilitar logs del plano de control del clúster
# (se configura en el módulo EKS; aquí se documenta la dependencia)
# Para activar: añadir en main.tf dentro del módulo eks:
#   cluster_enabled_log_types = ["api", "audit", "authenticator", "controllerManager", "scheduler"]
# =============================================================
