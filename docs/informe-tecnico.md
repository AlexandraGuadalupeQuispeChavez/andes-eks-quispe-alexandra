# Informe Técnico — S09 AP7
## Despliegue de Aplicación en Amazon EKS

---

**Nombre completo:** Alexandra Guadalupe Quispe Chavez
**Código de estudiante:** quispe-alexandra
**Actividad:** S09 AP7 — Proyecto Andes Market
**Fecha de entrega:** ___________________
**Repositorio GitHub:** https://github.com/AlexandraGuadalupeQuispeChavez/andes-eks-quispe-alexandra
**Video de demostración (5–8 min):** https://___________________

---

## Tabla de Contenidos

1. [Portada e Información del Proyecto](#1-portada)
2. [Diagrama de Arquitectura](#2-arquitectura)
3. [Fases de Implementación](#3-fases)
4. [Preguntas de Comprensión](#4-preguntas)
5. [Problemas y Soluciones](#5-problemas)
6. [Estimación de Costos](#6-costos)

---

## 1. Portada

| Campo | Valor |
|-------|-------|
| Proyecto | Andes Market — EKS Deployment |
| Alumno | Alexandra Guadalupe Quispe Chavez |
| Código | quispe-alexandra |
| Actividad | S09 AP7 |
| Región AWS | us-east-1 |
| Clúster EKS | andes-eks-quispe |
| Versión K8s | 1.30 |
| Repositorio | https://github.com/AlexandraGuadalupeQuispeChavez/andes-eks-quispe-alexandra |

---

## 2. Diagrama de Arquitectura

```
                        INTERNET
                           │
                    ┌──────▼──────┐
                    │  AWS ALB    │  (internet-facing)
                    │  (Ingress)  │
                    └──────┬──────┘
                 /         │         /api
           ┌────▼────┐     │    ┌────▼────┐
           │Frontend │     │    │   API   │
           │ Nginx   │     │    │ Node.js │
           │(2 pods) │     │    │(2-6 pods│
           └─────────┘     │    └────┬────┘
                           │         │
                           │    ┌────▼────┐
                           │    │   DB    │
                           │    │Postgres │
                           │    │(1 pod)  │
                           │    └─────────┘
                                     │
                              PVC gp3 (5Gi)
                             (EBS encrypted)

VPC 10.0.0.0/16
├── Subred Pública  us-east-1a  10.0.1.0/24  (ALB, NAT GW)
├── Subred Pública  us-east-1b  10.0.2.0/24  (ALB)
├── Subred Privada  us-east-1a  10.0.11.0/24 (Nodos EKS)
└── Subred Privada  us-east-1b  10.0.12.0/24 (Nodos EKS)

Componentes AWS:
  EKS Control Plane → CloudWatch Logs
  Node Group (2× t3.small) → CloudWatch Metrics (Container Insights)
  ECR (frontend + api) → scan_on_push
  GitHub Actions → OIDC → IAM Role → ECR push + EKS rollout
```

> **Evidencia:** _(captura de pantalla del diagrama en la consola AWS o herramienta de diagramación)_

---

## 3. Fases de Implementación

### Fase 1 — Preparación del entorno

**Objetivo:** Configurar AWS CLI, kubectl, Terraform y el repositorio.

**Comandos ejecutados:**
```bash
aws configure              # Configurar credenciales temporales
terraform -version         # Verificar >= 1.6.0
kubectl version --client   # Verificar cliente
```

**Evidencia:**
> _(capturas de pantalla de los comandos anteriores y de la consola AWS)_

---

### Fase 2 — Infraestructura con Terraform (VPC + EKS)

**Objetivo:** Crear VPC, subredes, NAT Gateway y clúster EKS.

**Comandos ejecutados:**
```bash
cd infra/
terraform init
terraform plan -out=plan.tfplan
terraform apply plan.tfplan
```

**Outputs importantes:**
```
cluster_endpoint        = https://XXXX.gr7.us-east-1.eks.amazonaws.com
ecr_api_url             = 123456789012.dkr.ecr.us-east-1.amazonaws.com/andes-market/api
ecr_frontend_url        = 123456789012.dkr.ecr.us-east-1.amazonaws.com/andes-market/frontend
kubeconfig_command      = aws eks update-kubeconfig --region us-east-1 --name andes-eks-quispe
nat_gateway_ip          = X.X.X.X
```

**Evidencia:**
> _(captura de `terraform apply` finalizado y de la consola EKS)_

---

### Fase 3 — Repositorios ECR + Build de imágenes

**Objetivo:** Construir imágenes multi-stage y subirlas a ECR.

**Comandos ejecutados:**
```bash
# Login ECR
aws ecr get-login-password --region us-east-1 | \
  docker login --username AWS --password-stdin \
  123456789012.dkr.ecr.us-east-1.amazonaws.com

# Build y push API
docker build -t andes-market/api:v1.0.0 apps/api/
docker tag  andes-market/api:v1.0.0 \
  123456789012.dkr.ecr.us-east-1.amazonaws.com/andes-market/api:v1.0.0
docker push 123456789012.dkr.ecr.us-east-1.amazonaws.com/andes-market/api:v1.0.0

# Build y push Frontend
docker build -t andes-market/frontend:v1.0.0 apps/frontend/
docker tag  andes-market/frontend:v1.0.0 \
  123456789012.dkr.ecr.us-east-1.amazonaws.com/andes-market/frontend:v1.0.0
docker push 123456789012.dkr.ecr.us-east-1.amazonaws.com/andes-market/frontend:v1.0.0
```

**Evidencia:**
> _(captura del ECR en la consola con las imágenes `v1.0.0` y resultado de scan)_

---

### Fase 4 — Despliegue de manifiestos Kubernetes

**Objetivo:** Crear namespace, StorageClass, Secret, DB, API y Frontend.

**Comandos ejecutados:**
```bash
# Configurar kubectl
aws eks update-kubeconfig --region us-east-1 --name andes-eks-quispe

# Reemplazar <ACCOUNT_ID> en los manifiestos
ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
sed -i "s/<ACCOUNT_ID>/$ACCOUNT/g" k8s/api.yaml k8s/frontend.yaml k8s/cloudwatch-agent.yaml

# Aplicar en orden
kubectl apply -f k8s/namespace.yaml
kubectl apply -f k8s/storageclass-gp3.yaml

# Crear el Secret con valores reales (NO subir al repo)
kubectl create secret generic db-credentials \
  --from-literal=POSTGRES_DB=andesdb \
  --from-literal=POSTGRES_USER=andesuser \
  --from-literal=POSTGRES_PASSWORD=<PASSWORD_SEGURA> \
  -n andes-prod

kubectl apply -f k8s/configmap-secret.yaml.example  # Solo el ConfigMap
kubectl apply -f k8s/db.yaml
kubectl apply -f k8s/api.yaml
kubectl apply -f k8s/frontend.yaml
kubectl apply -f k8s/ingress.yaml
kubectl apply -f k8s/hpa.yaml
kubectl apply -f k8s/cloudwatch-agent.yaml
```

**Verificación:**
```bash
kubectl get all -n andes-prod
kubectl get ingress -n andes-prod
```

**Evidencia:**
> _(captura de `kubectl get all -n andes-prod` con todos los pods `Running`)_

---

### Fase 5 — Verificación de la aplicación

**Objetivo:** Comprobar que la tienda funciona end-to-end.

**Comandos ejecutados:**
```bash
# Obtener URL del ALB
ALB=$(kubectl get ingress andes-ingress -n andes-prod \
  -o jsonpath='{.status.loadBalancer.ingress[0].hostname}')
echo "URL: http://$ALB"

# Probar API
curl http://$ALB/api/products
curl -X POST http://$ALB/api/products \
  -H "Content-Type: application/json" \
  -d '{"name":"Quinua","price":12.5,"stock":100}'

# Abrir en navegador
echo "Abrir: http://$ALB"
```

**Evidencia:**
> _(captura del navegador con la tienda Andes Market mostrando productos)_

---

### Fase 6 — CloudWatch Container Insights

**Objetivo:** Verificar que los logs y métricas llegan a CloudWatch.

**Verificación:**
```bash
kubectl get pods -n amazon-cloudwatch
# Revisar en AWS Console → CloudWatch → Insights → Container Insights
# Log groups: /aws/eks/andes-eks-quispe/andes-prod
```

**Evidencia:**
> _(captura de CloudWatch Container Insights con métricas del clúster)_

---

### Fase 7 — Rolling Update (v1.0.0 → v1.1.0)

**Objetivo:** Actualizar la API sin downtime y verificar con curl.

**Comandos ejecutados:**
```bash
# Terminal 1: bucle de verificación
./load-test/curl-rollout.sh http://$ALB/api/products

# Terminal 2: actualizar la imagen (cambiar API_VERSION a 1.1.0)
# Primero editar apps/api/src/index.js: API_VERSION default a "1.1.0"
# o pasar la variable en el ConfigMap
kubectl set env configmap/api-config API_VERSION=1.1.0 -n andes-prod

# Rebuild y push v1.1.0
ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
docker build -t $ACCOUNT.dkr.ecr.us-east-1.amazonaws.com/andes-market/api:v1.1.0 apps/api/
docker push $ACCOUNT.dkr.ecr.us-east-1.amazonaws.com/andes-market/api:v1.1.0

# Actualizar deployment
kubectl set image deployment/api \
  api=$ACCOUNT.dkr.ecr.us-east-1.amazonaws.com/andes-market/api:v1.1.0 \
  -n andes-prod
kubectl rollout status deployment/api -n andes-prod
```

**Rollback (si es necesario):**
```bash
kubectl rollout undo deployment/api -n andes-prod
kubectl rollout status deployment/api -n andes-prod
```

**Evidencia:**
> _(captura del bucle curl mostrando todos los 200 OK durante el rollout,
> y el cambio de versión de `1.0.0` a `1.1.0`)_

---

### Fase 8 — HPA y prueba de carga

**Objetivo:** Verificar que el HPA escala automáticamente bajo carga.

**Comandos ejecutados:**
```bash
# En una terminal: monitorear HPA
watch -n 5 "kubectl get hpa api-hpa -n andes-prod && \
            kubectl get pods -n andes-prod -l app=api"

# En otra terminal: ejecutar carga
k6 run load-test/k6-load-test.js --env ALB_URL=http://$ALB
```

**Evidencia:**
> _(capturas del HPA mostrando el escalado de 2 a N réplicas,
> y el resumen de k6 con p(95) < 500 ms)_

---

### Fase 9 — Pipeline CI/CD con GitHub Actions

**Objetivo:** Verificar el pipeline OIDC → ECR → EKS.

**Pasos:**
1. Configurar secreto `AWS_ROLE_ARN` en GitHub → Settings → Secrets
2. Hacer push a `main` con un cambio en `apps/api/`
3. Verificar la ejecución en GitHub → Actions

**Evidencia:**
> _(captura del workflow de GitHub Actions con todos los steps en verde)_

---

## 4. Preguntas de Comprensión

### P1 — ¿Por qué se usa un solo NAT Gateway y no uno por AZ?

**Respuesta base:**
Un NAT Gateway por AZ ofrece mayor resiliencia (si una AZ falla, el tráfico de las
otras AZs no se ve afectado), pero duplica o triplica el costo. Para este proyecto
académico con recursos limitados (créditos AWS), se usa un solo NAT Gateway en la
AZ `us-east-1a`. En producción con SLA elevado se recomendaría uno por AZ.

**Evidencia:**
> _(diagrama o captura de la configuración de red)_

---

### P2 — ¿Qué es IRSA y por qué se usa en lugar de instance profiles?

**Respuesta base:**
IRSA (IAM Roles for Service Accounts) permite asociar un rol IAM directamente a
una Service Account de Kubernetes usando el proveedor OIDC del clúster. Esto aplica
el principio de menor privilegio a nivel de pod: solo los pods que usen esa Service
Account tienen el permiso, no todos los pods del nodo. Con un instance profile
(perfile de instancia EC2), todos los pods del nodo comparten las mismas credenciales,
lo que amplía la superficie de ataque.

**Evidencia:**
> _(captura del rol IAM en la consola, anotación en la Service Account)_

---

### P3 — ¿Qué garantiza `maxUnavailable: 0` en el RollingUpdate?

**Respuesta base:**
`maxUnavailable: 0` garantiza que durante el despliegue siempre exista al menos el
número mínimo de réplicas en estado `Ready`. Kubernetes no termina ningún pod antiguo
hasta que el nuevo pod haya pasado el `readinessProbe`. Combinado con `maxSurge: 1`,
el clúster crea un pod adicional (3 en lugar de 2), espera a que esté listo y solo
entonces elimina uno antiguo. Esto asegura cero downtime.

**Evidencia:**
> _(captura del bucle curl durante el rollout sin ningún error 5xx)_

---

### P4 — ¿Cómo funciona el HPA con `metrics-server`?

**Respuesta base:**
El HPA consulta `metrics-server` cada 15 s (por defecto) para obtener el uso de CPU
de los pods objetivo. Si el promedio supera el 60% del `request` declarado, aumenta
el número de réplicas según la fórmula:
`réplicas_deseadas = ceil(actual / objetivo * réplicas_actuales)`.
El `stabilizationWindowSeconds` (60 s para scale-up, 180 s para scale-down) evita
el flapping. `metrics-server` agrega las métricas de los kubelets de cada nodo.

**Evidencia:**
> _(captura de `kubectl describe hpa api-hpa -n andes-prod` durante la prueba de carga)_

---

### P5 — ¿Por qué los Dockerfiles usan multi-stage y usuario no root?

**Respuesta base:**
**Multi-stage** reduce el tamaño de la imagen final: la etapa `builder` instala
dependencias de compilación que no se necesitan en producción. La imagen final
solo contiene el runtime y el código, reduciendo la superficie de ataque y el
tiempo de pull.

**Usuario no root** sigue el principio de menor privilegio: si un atacante
explota una vulnerabilidad en la aplicación, no obtiene privilegios de root en
el contenedor y tiene menos capacidad de moverse lateralmente o modificar el sistema
de archivos del nodo.

**Evidencia:**
> _(captura de `docker inspect` mostrando el usuario de la imagen, y comparación de tamaños)_

---

### P6 — ¿Cómo evita el pipeline de GitHub Actions usar llaves estáticas de AWS?

**Respuesta base:**
GitHub Actions con OIDC genera un token JWT firmado por GitHub para cada ejecución
del workflow. AWS STS valida ese token contra el proveedor OIDC registrado
(`token.actions.githubusercontent.com`) y emite credenciales temporales (15 min
de duración) mediante `sts:AssumeRoleWithWebIdentity`. Las condiciones `StringEquals`
en la política del rol restringen el acceso al repositorio y rama específicos,
eliminando la necesidad de almacenar `AWS_ACCESS_KEY_ID` y `AWS_SECRET_ACCESS_KEY`
como secretos de larga duración.

**Evidencia:**
> _(captura del workflow en verde y del rol IAM en la consola AWS)_

---

## 5. Problemas y Soluciones

| # | Problema | Causa | Solución |
|---|----------|-------|----------|
| 1 | `terraform apply` falla en el provider `kubernetes` | El clúster no existe aún cuando se inicializa el provider | Ejecutar `terraform apply -target=module.eks` primero, luego `terraform apply` completo |
| 2 | Pods de la API en `CrashLoopBackOff` | La DB no está lista cuando arranca la API | Agregar `initialDelaySeconds: 10` en el `readinessProbe`; la API reintenta la conexión |
| 3 | ALB no se crea | Falta la etiqueta `kubernetes.io/role/elb=1` en subredes públicas | Verificar etiquetas con `aws ec2 describe-subnets` y reaplicar `main.tf` |
| 4 | HPA muestra `<unknown>/60%` | `metrics-server` no instalado o no tiene permisos | Verificar `kubectl top pods -n andes-prod`; reinstalar metrics-server con Helm |
| 5 | Error OIDC en GitHub Actions | El proveedor OIDC de GitHub no está registrado en AWS | Crear el OIDC provider en IAM: `aws iam create-open-id-connect-provider ...` |

---

## 6. Estimación de Costos (24/7, us-east-1)

> Precios aproximados a noviembre 2026. Usar la [calculadora oficial de AWS](https://calculator.aws).

| Servicio | Configuración | Costo/mes estimado |
|----------|---------------|--------------------|
| EKS Control Plane | 1 clúster | ~$73.00 |
| EC2 Nodos (t3.small × 2) | 2 × $0.023/h × 730 h | ~$33.58 |
| NAT Gateway | 1 × $0.045/h + datos | ~$32.85 + datos |
| ALB | 1 × ~$0.008/LCU-h | ~$18.00 |
| ECR | 2 repos, ~1 GB | ~$0.10 |
| EBS gp3 (5 Gi DB + 20 Gi nodos) | ~65 Gi total | ~$5.20 |
| CloudWatch Logs (7 días) | ~5 GB/mes | ~$2.50 |
| **Total estimado** | | **~$165/mes** |

**Recomendación para ahorrar créditos académicos:**
- Usar `t3.small` en lugar de instancias más grandes.
- Un solo NAT Gateway (ya implementado).
- Destruir la infraestructura después de cada sesión de trabajo:
  ```bash
  terraform destroy -auto-approve
  ```

---

*Documento generado para S09 AP7 — Andes Market EKS Deployment*
*Alumna: Alexandra Guadalupe Quispe Chavez | quispe-alexandra*
