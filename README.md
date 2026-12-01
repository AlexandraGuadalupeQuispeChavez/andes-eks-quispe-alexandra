# 🏔 Andes Market — EKS Deployment

**S09 AP7 | Alexandra Guadalupe Quispe Chavez | quispe-alexandra**
Región AWS: `us-east-1` | Clúster: `andes-eks-quispe` | K8s: `1.30`
Repositorio: https://github.com/AlexandraGuadalupeQuispeChavez/andes-eks-quispe-alexandra

> **Informe PDF:** ___________________
> **Video de demostración (5–8 min):** https://drive.google.com/file/d/17GrZGa4_zZfiL0m3BkqeA5AaVCqaoJ1w/view?usp=sharing

---

## Arquitectura

```
Internet → ALB (internet-facing)
           ├── /      → frontend (Nginx, 2 réplicas)
           └── /api   → api (Node.js, 2–6 réplicas, HPA)
                              └── db (PostgreSQL StatefulSet, PVC gp3 5Gi)

VPC 10.0.0.0/16  |  2 AZs  |  1 NAT Gateway
Nodos: 2× t3.small en subredes privadas
ECR: andes-market/frontend + andes-market/api (scan_on_push)
CI/CD: GitHub Actions OIDC → ECR → kubectl rollout
```

---

## Estructura del repositorio

```
.
├── infra/                    # Terraform: VPC, EKS, ECR, IAM, Helm addons
│   ├── providers.tf
│   ├── variables.tf
│   ├── main.tf               # VPC, subredes, IGW, NAT, EKS module
│   ├── ecr.tf
│   ├── iam.tf                # Roles IRSA: LBC, EBS-CSI, CW Agent, GitHub
│   ├── addons.tf             # Helm: metrics-server, aws-load-balancer-controller
│   ├── cloudwatch.tf         # Log groups CloudWatch
│   ├── outputs.tf
│   └── policies/
│       └── lbc-iam-policy.json
├── apps/
│   ├── api/                  # Node.js + Express (GET/POST /api/products)
│   │   ├── src/index.js
│   │   ├── package.json
│   │   └── Dockerfile        # Multi-stage, non-root
│   └── frontend/             # HTML/JS estático + Nginx
│       ├── src/index.html
│       ├── nginx.conf
│       └── Dockerfile        # Multi-stage, non-root (puerto 8080)
├── k8s/
│   ├── namespace.yaml
│   ├── storageclass-gp3.yaml
│   ├── configmap-secret.yaml.example  # Plantilla (NO subir secretos reales)
│   ├── db.yaml               # StatefulSet PostgreSQL + headless svc
│   ├── api.yaml              # Deployment + ClusterIP svc
│   ├── frontend.yaml         # Deployment + ClusterIP svc
│   ├── ingress.yaml          # ALB Ingress
│   ├── hpa.yaml              # HPA api (2–6 réplicas, 60% CPU)
│   └── cloudwatch-agent.yaml # DaemonSet CW Agent + Fluent Bit
├── .github/workflows/
│   └── deploy-api.yml        # CI/CD OIDC → ECR → EKS
├── load-test/
│   ├── k6-load-test.js       # Prueba de carga 3.5 min
│   ├── curl-rollout.sh       # Verificación zero-downtime
│   └── README.md
├── docs/
│   └── informe-tecnico.md    # Borrador estructurado del informe
└── .gitignore
```

---

## Crear toda la infraestructura (< 30 minutos)

### Prerrequisitos

```bash
# Verificar herramientas
aws --version          # >= 2.x
terraform -version     # >= 1.6.0
kubectl version --client
docker --version
helm version
```

### Paso 1 — Infraestructura con Terraform

```bash
cd infra/

# Primera vez: descargar módulos y providers
terraform init

# Revisar el plan
terraform plan -out=plan.tfplan

# Aplicar (≈ 15–20 minutos: EKS tarda ~12 min)
terraform apply plan.tfplan

# Guardar outputs importantes
terraform output -json > ../docs/tf-outputs.json
```

### Paso 2 — Configurar kubectl

```bash
aws eks update-kubeconfig \
  --region us-east-1 \
  --name andes-eks-quispe

kubectl get nodes    # Debe mostrar 2 nodos Ready
```

### Paso 3 — Build y push de imágenes

```bash
ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
REGION=us-east-1

# Login ECR
aws ecr get-login-password --region $REGION | \
  docker login --username AWS \
  --password-stdin $ACCOUNT.dkr.ecr.$REGION.amazonaws.com

# API v1.0.0
docker build -t $ACCOUNT.dkr.ecr.$REGION.amazonaws.com/andes-market/api:v1.0.0 \
  apps/api/
docker push $ACCOUNT.dkr.ecr.$REGION.amazonaws.com/andes-market/api:v1.0.0

# Frontend v1.0.0
docker build -t $ACCOUNT.dkr.ecr.$REGION.amazonaws.com/andes-market/frontend:v1.0.0 \
  apps/frontend/
docker push $ACCOUNT.dkr.ecr.$REGION.amazonaws.com/andes-market/frontend:v1.0.0
```

### Paso 4 — Reemplazar ACCOUNT_ID en manifiestos

```bash
ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
# Linux/macOS:
sed -i "s/<ACCOUNT_ID>/$ACCOUNT/g" \
  k8s/api.yaml k8s/frontend.yaml k8s/cloudwatch-agent.yaml
# Windows PowerShell:
# (Get-Content k8s\api.yaml) -replace '<ACCOUNT_ID>', $ACCOUNT | Set-Content k8s\api.yaml
```

### Paso 5 — Desplegar manifiestos

```bash
kubectl apply -f k8s/namespace.yaml
kubectl apply -f k8s/storageclass-gp3.yaml

# Crear el Secret con tu contraseña real (NO subir al repo)
kubectl create secret generic db-credentials \
  --from-literal=POSTGRES_DB=andesdb \
  --from-literal=POSTGRES_USER=andesuser \
  --from-literal=POSTGRES_PASSWORD=MiPasswordSegura123 \
  -n andes-prod

# Aplicar el ConfigMap (del archivo .example, solo la parte ConfigMap)
kubectl apply -f - <<EOF
apiVersion: v1
kind: ConfigMap
metadata:
  name: api-config
  namespace: andes-prod
data:
  API_VERSION: "1.0.0"
  PORT: "3000"
  DB_HOST: "db"
  DB_PORT: "5432"
  DB_NAME: "andesdb"
  DB_USER: "andesuser"
EOF

kubectl apply -f k8s/db.yaml
kubectl apply -f k8s/api.yaml
kubectl apply -f k8s/frontend.yaml
kubectl apply -f k8s/ingress.yaml
kubectl apply -f k8s/hpa.yaml
kubectl apply -f k8s/cloudwatch-agent.yaml

# Verificar que todo está Running (esperar ~2 min)
kubectl get all -n andes-prod
```

### Paso 6 — Obtener la URL y probar

```bash
ALB=$(kubectl get ingress andes-ingress -n andes-prod \
  -o jsonpath='{.status.loadBalancer.ingress[0].hostname}')
echo "Tienda: http://$ALB"
echo "API:    http://$ALB/api/products"

# Prueba rápida
curl http://$ALB/api/products
curl -X POST http://$ALB/api/products \
  -H "Content-Type: application/json" \
  -d '{"name":"Quinua Real","price":12.5,"stock":100}'
```

---

## Prueba de HPA (escalado automático)

```bash
# Terminal 1 — monitorear HPA y pods
watch -n 5 "kubectl get hpa api-hpa -n andes-prod; \
            echo '---'; \
            kubectl get pods -n andes-prod -l app=api"

# Terminal 2 — prueba de carga k6
k6 run load-test/k6-load-test.js \
  --env ALB_URL=http://$ALB

# El HPA debe escalar de 2 a más réplicas cuando CPU > 60%
```

---

## Prueba de Rolling Update (zero-downtime)

```bash
# Terminal 1 — bucle de verificación
./load-test/curl-rollout.sh http://$ALB/api/products

# Terminal 2 — lanzar rollout a v1.1.0
ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
kubectl set image deployment/api \
  api=$ACCOUNT.dkr.ecr.us-east-1.amazonaws.com/andes-market/api:v1.1.0 \
  -n andes-prod
kubectl rollout status deployment/api -n andes-prod

# Verificar en Terminal 1: todos los requests deben ser 200 OK
# La versión cambiará gradualmente de 1.0.0 a 1.1.0
```

## Rollback

```bash
# Volver a la versión anterior inmediatamente
kubectl rollout undo deployment/api -n andes-prod
kubectl rollout status deployment/api -n andes-prod

# Ver historial de rollouts
kubectl rollout history deployment/api -n andes-prod
```

---

## Configurar CI/CD (GitHub Actions)

1. Obtener el ARN del rol de GitHub Actions:
   ```bash
   terraform output github_actions_role_arn
   ```

2. En GitHub → Settings → Secrets → Actions, crear:
   - `AWS_ROLE_ARN` = el ARN del output anterior

3. El repositorio ya está configurado en `infra/iam.tf`:
   ```hcl
   values = ["repo:AlexandraGuadalupeQuispeChavez/andes-eks-quispe-alexandra:ref:refs/heads/main"]
   ```

4. Push a `main` con un cambio en `apps/api/` para disparar el pipeline.

---

## Destruir toda la infraestructura

```bash
# Eliminar manifiestos K8s primero (para limpiar el ALB y los EBS)
kubectl delete -f k8s/ingress.yaml
kubectl delete -f k8s/frontend.yaml
kubectl delete -f k8s/api.yaml
kubectl delete -f k8s/db.yaml
kubectl delete namespace andes-prod
kubectl delete namespace amazon-cloudwatch

# Esperar ~2 min a que el ALB y los EBS sean liberados, luego:
cd infra/
terraform destroy -auto-approve

# Verificar que no quedan recursos huérfanos
aws eks list-clusters --region us-east-1
aws ecr describe-repositories --region us-east-1
```

> ⚠️ Destruir siempre antes de cerrar sesión para no consumir créditos innecesarios.

---

## Etiquetas AWS

Todos los recursos tienen las etiquetas obligatorias del proyecto:

| Etiqueta | Valor |
|----------|-------|
| `Proyecto` | `AP7` |
| `Alumno` | `quispe-alexandra` |

---

*S09 AP7 — Andes Market EKS · Alexandra Guadalupe Quispe Chavez · quispe-alexandra*
