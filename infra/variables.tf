variable "aws_region" {
  description = "Región AWS donde se despliega el proyecto"
  type        = string
  default     = "us-east-1"
}

variable "cluster_name" {
  description = "Nombre del clúster EKS"
  type        = string
  default     = "andes-eks-quispe"
}

variable "kubernetes_version" {
  description = "Versión de Kubernetes con soporte estándar vigente en EKS"
  type        = string
  default     = "1.30"
}

variable "vpc_cidr" {
  description = "CIDR de la VPC"
  type        = string
  default     = "10.0.0.0/16"
}

variable "availability_zones" {
  description = "Zonas de disponibilidad a usar (mínimo 2)"
  type        = list(string)
  default     = ["us-east-1a", "us-east-1b"]
}

variable "public_subnet_cidrs" {
  description = "CIDRs de las subredes públicas"
  type        = list(string)
  default     = ["10.0.1.0/24", "10.0.2.0/24"]
}

variable "private_subnet_cidrs" {
  description = "CIDRs de las subredes privadas"
  type        = list(string)
  default     = ["10.0.11.0/24", "10.0.12.0/24"]
}

variable "node_instance_type" {
  description = "Tipo de instancia para los nodos del clúster (nunca t3.medium)"
  type        = string
  default     = "t3.small"

  validation {
    condition     = var.node_instance_type != "t3.medium"
    error_message = "No usar t3.medium por restricción del proyecto. Usar t3.small o c7i-flex.large."
  }
}

variable "node_desired_size" {
  description = "Número deseado de nodos"
  type        = number
  default     = 2
}

variable "node_min_size" {
  description = "Número mínimo de nodos"
  type        = number
  default     = 1
}

variable "node_max_size" {
  description = "Número máximo de nodos"
  type        = number
  default     = 3
}

variable "api_image_tag" {
  description = "Tag semántico de la imagen de la API en ECR"
  type        = string
  default     = "v1.0.0"
}

variable "frontend_image_tag" {
  description = "Tag semántico de la imagen del frontend en ECR"
  type        = string
  default     = "v1.0.0"
}

variable "lbc_chart_version" {
  description = "Versión del Helm chart aws-load-balancer-controller"
  type        = string
  default     = "1.7.2"
}

variable "metrics_server_chart_version" {
  description = "Versión del Helm chart metrics-server"
  type        = string
  default     = "3.12.1"
}
