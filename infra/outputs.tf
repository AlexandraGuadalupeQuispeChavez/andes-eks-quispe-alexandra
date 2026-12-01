output "cluster_name" {
  description = "Nombre del clúster EKS"
  value       = module.eks.cluster_name
}

output "cluster_endpoint" {
  description = "Endpoint del API server de EKS"
  value       = module.eks.cluster_endpoint
}

output "cluster_oidc_issuer_url" {
  description = "URL del proveedor OIDC del clúster"
  value       = module.eks.cluster_oidc_issuer_url
}

output "kubeconfig_command" {
  description = "Comando para configurar kubectl"
  value       = "aws eks update-kubeconfig --region ${var.aws_region} --name ${var.cluster_name}"
}

output "ecr_api_url" {
  description = "URL del repositorio ECR para la API"
  value       = aws_ecr_repository.api.repository_url
}

output "ecr_frontend_url" {
  description = "URL del repositorio ECR para el frontend"
  value       = aws_ecr_repository.frontend.repository_url
}

output "vpc_id" {
  description = "ID de la VPC creada"
  value       = aws_vpc.main.id
}

output "private_subnet_ids" {
  description = "IDs de las subredes privadas"
  value       = aws_subnet.private[*].id
}

output "public_subnet_ids" {
  description = "IDs de las subredes públicas"
  value       = aws_subnet.public[*].id
}

output "nat_gateway_ip" {
  description = "IP pública del NAT Gateway"
  value       = aws_eip.nat.public_ip
}

output "github_actions_role_arn" {
  description = "ARN del rol IAM para GitHub Actions OIDC"
  value       = aws_iam_role.github_actions.arn
}

output "lbc_role_arn" {
  description = "ARN del rol IAM para el AWS Load Balancer Controller"
  value       = aws_iam_role.lbc.arn
}

output "ebs_csi_role_arn" {
  description = "ARN del rol IAM para el EBS CSI Driver"
  value       = aws_iam_role.ebs_csi.arn
}
