# VisionNxt DSMS-Camera — Complete Software Build Prompt
### AI-Powered Digital Safety Monitoring System for Industrial Facilities
#### Deployed at BPCL Bina Refinery | Single instruction document for Claude Code

---

## 1. WHAT YOU ARE BUILDING

**VisionNxt DSMS-Camera** is a real-time computer vision safety monitoring platform for oil & gas and industrial facilities. It ingests live RTSP camera streams, runs AI safety models, and generates instant violation alerts to HSE teams and contractors.

### The system does this in real time:
```
IP Camera (RTSP) → Stream Ingester → Frame Queue → AI Inference Engine → Violation Detector
                                                                              ↓
                                               Alert Processor → Dashboard → Notification → Contractor
                                                                    ↓
                                              Video Clip Capture → NAS Storage → Evidence Viewer
```

### 9 AI Safety Usecases (all deployed simultaneously):
| # | Usecase | Sub-cases | Alert Latency | Min Accuracy |
|---|---------|-----------|--------------|-------------|
| UC-01 | PPE Detection | Helmet, Safety Jacket, Safety Shoe | ≤ 500ms | mAP@50 ≥ 80% |
| UC-02 | Camera Tampering | Hand block, Blackout, Object, Low-freq, Low illumination | ≤ 200ms | F1 ≥ 85% |
| UC-03 | Fire & Smoke | Visible flame, Smoke persistence | ≤ 800ms | mAP@50 ≥ 80% |
| UC-04 | Intrusion Detection | Confined space, Excavation crossing | ≤ 400ms | mAP@50 ≥ 85% |
| UC-05 | Barricade Absence | Excavation, Lifting, Handrail, Grating, Floor openings | ≤ 600ms | mAP@50 ≥ 75% |
| UC-06 | Working at Height | Scaffold (4), Ladder/Walk (4), Harness/Hook (5) = 13 sub-UCs | ≤ 600ms | mAP@50 ≥ 75% |
| UC-07 | Person Falling | Height >2m, sudden orientation change | ≤ 500ms | Precision ≥ 90% |
| UC-08 | No Motion | Collapsed/unconscious person (configured time threshold) | ≤ 1000ms | Precision ≥ 85% |
| UC-09 | Lifting Safety | Intrusion in lift zone, Barricade absence, Worker positioning, Path obstruction | ≤ 600ms | mAP@50 ≥ 75% |

---

## 2. SYSTEM ARCHITECTURE

Five independent microservices, containerised in Docker + Kubernetes:

```
┌────────────────────────────────────────────────────────────────────┐
│  SERVICE 1: stream-ingester  (Python + OpenCV + GStreamer)          │
│  Pulls RTSP streams, extracts frames at configured FPS, pushes     │
│  frames into Redis Streams per camera                              │
└──────────────────────────┬─────────────────────────────────────────┘
                           │ Redis Streams (frames)
┌──────────────────────────▼─────────────────────────────────────────┐
│  SERVICE 2: inference-engine  (Python + YOLOv8 + FastAPI)          │
│  Reads frames, runs all enabled models, applies NMS + zone filter, │
│  writes detections to Redis Streams. GPU-accelerated.              │
└──────────────────────────┬─────────────────────────────────────────┘
                           │ Redis Streams (detections)
┌──────────────────────────▼─────────────────────────────────────────┐
│  SERVICE 3: alert-processor  (Python + FastAPI)                     │
│  Reads detections, applies alert rules, deduplicates, saves to DB, │
│  captures video clip to NAS, publishes to WebSocket, triggers SMS  │
└──────────────────────────┬─────────────────────────────────────────┘
                           │ PostgreSQL + NAS + WebSocket
┌──────────────────────────▼─────────────────────────────────────────┐
│  SERVICE 4: platform-api  (Node.js + Express + TypeScript)         │
│  REST API for web dashboard: cameras, users, violations, reports,  │
│  system config, cloud export. JWT auth + RBAC.                     │
└──────────────────────────┬─────────────────────────────────────────┘
                           │ REST + WebSocket
┌──────────────────────────▼─────────────────────────────────────────┐
│  SERVICE 5: web-frontend  (React + TypeScript + Vite)              │
│  Full-featured safety dashboard: 12 screens, live camera grid,     │
│  violation timeline, contractor portal, reports, KPIs              │
└────────────────────────────────────────────────────────────────────┘
```

---

## 3. TECH STACK

```
AI / Inference:   Python 3.11 · PyTorch 2.1 · Ultralytics YOLOv8 · CUDA 12
Streaming:        Python · OpenCV · GStreamer · FFmpeg · aiortsp
Message Queue:    Redis 7 Streams (frames, detections, alerts)
Alert Service:    Python · FastAPI · Celery
Backend API:      Node.js 20 · Express 5 · TypeScript · Prisma ORM
Database:         PostgreSQL 16
Cache:            Redis 7
Video Storage:    NAS (NFS mount) · FFmpeg (clip extraction)
Cloud Pipeline:   AWS S3 (clips) · PostgreSQL (cloud DB replica)
Frontend:         React 18 · TypeScript · Vite · Tailwind CSS · shadcn/ui
Real-time:        Socket.io (WebSocket)
Video Player:     Video.js + HLS.js
Charts:           Recharts + Chart.js
Auth:             JWT + bcrypt + TOTP (2FA via speakeasy)
Notifications:    Nodemailer (email) + Twilio (SMS)
Container:        Docker · docker-compose (dev) · Kubernetes (prod)
GPU:              NVIDIA CUDA - supports T4 / V100 / A100
```

---

## 4. FILE STRUCTURE

```
visionnxt-dsms/
├── services/
│   ├── stream-ingester/           Python service
│   │   ├── main.py                Entry: manages camera pool
│   │   ├── rtsp_reader.py         RTSP connection + reconnect logic
│   │   ├── frame_publisher.py     Publishes frames to Redis Streams
│   │   ├── stream_health.py       Monitors stream health, detects tamper
│   │   └── config.py              Camera config loader
│   │
│   ├── inference-engine/          Python GPU service
│   │   ├── main.py                Entry: worker pool per GPU
│   │   ├── model_manager.py       Load/unload YOLOv8 models per usecase
│   │   ├── inference_worker.py    Reads frames, runs inference, writes detections
│   │   ├── zone_filter.py         ROI/polygon zone filtering per camera
│   │   ├── nms_processor.py       Non-max suppression + deduplication
│   │   ├── usecases/              Per-usecase detection logic
│   │   │   ├── ppe_detector.py    PPE: helmet, jacket, shoe classification
│   │   │   ├── tamper_detector.py Camera tamper: 5 scenarios
│   │   │   ├── fire_detector.py   Fire + smoke: temporal filter
│   │   │   ├── intrusion_detector.py  Polygon zone crossing
│   │   │   ├── barricade_detector.py  Barricade presence/absence
│   │   │   ├── height_detector.py     Working at height: 13 sub-UCs
│   │   │   ├── fall_detector.py       Person fall: skeleton + orientation
│   │   │   ├── nomotion_detector.py   No motion: time-threshold
│   │   │   └── lifting_detector.py    Lifting safety: 4 scenarios
│   │   └── config.py
│   │
│   ├── alert-processor/           Python service
│   │   ├── main.py                Entry: reads detections from Redis
│   │   ├── alert_rules.py         Threshold, cooldown, deduplication rules
│   │   ├── violation_saver.py     Saves violations to PostgreSQL
│   │   ├── clip_extractor.py      FFmpeg: extract 10-second violation clip
│   │   ├── screenshot_saver.py    Save annotated frame to NAS
│   │   ├── notifier.py            Email + SMS notification dispatch
│   │   ├── cloud_publisher.py     Push alerts to cloud DB + S3
│   │   └── ws_broadcaster.py      Broadcast to WebSocket clients
│   │
│   ├── platform-api/              Node.js + TypeScript
│   │   ├── src/
│   │   │   ├── routes/
│   │   │   │   ├── auth.ts        Login, logout, 2FA, JWT refresh
│   │   │   │   ├── cameras.ts     Camera CRUD + config + stream status
│   │   │   │   ├── violations.ts  List, filter, export, acknowledge
│   │   │   │   ├── alerts.ts      Alert rules, thresholds, schedules
│   │   │   │   ├── users.ts       User management + roles
│   │   │   │   ├── zones.ts       Zone/area polygon configuration
│   │   │   │   ├── models.ts      Model version management + deployment
│   │   │   │   ├── reports.ts     Generate PDF/Excel reports
│   │   │   │   ├── health.ts      VA server + GPU + stream health
│   │   │   │   ├── contractors.ts Contractor portal: accept/reject
│   │   │   │   ├── kpi.ts         KPI metrics + cloud sync
│   │   │   │   └── clips.ts       Video clip retrieval from NAS
│   │   │   ├── services/
│   │   │   │   ├── reportBuilder.ts    Excel + PDF report generation
│   │   │   │   ├── cloudSync.ts        Push violations to cloud
│   │   │   │   └── socketServer.ts     WebSocket server
│   │   │   ├── middleware/
│   │   │   │   ├── auth.ts
│   │   │   │   └── rbac.ts        Role-based access control
│   │   │   ├── prisma/
│   │   │   │   └── schema.prisma
│   │   │   └── index.ts
│   │   └── package.json
│   │
│   └── web-frontend/              React + TypeScript
│       ├── src/
│       │   ├── pages/
│       │   │   ├── Login.tsx
│       │   │   ├── LiveView.tsx          12-camera matrix + event feed
│       │   │   ├── ViolationDashboard.tsx Hierarchy view + charts
│       │   │   ├── ViolationDetail.tsx   Evidence viewer + clip player
│       │   │   ├── CameraConfig.tsx      Camera + zone setup
│       │   │   ├── Reports.tsx           Multi-filter + export
│       │   │   ├── ContractorPortal.tsx  Accept/reject violations
│       │   │   ├── UserManagement.tsx
│       │   │   ├── ModelManagement.tsx   Deploy/rollback AI models
│       │   │   ├── SystemHealth.tsx      VA server + GPU health
│       │   │   ├── KPIDashboard.tsx      Usecase KPIs + trend charts
│       │   │   └── AlertConfig.tsx       Thresholds + notification rules
│       │   ├── components/
│       │   │   ├── camera/        CameraFeed.tsx ZoneOverlay.tsx BoundingBox.tsx
│       │   │   ├── violations/    ViolationCard.tsx EvidenceModal.tsx Timeline.tsx
│       │   │   ├── charts/        TrendChart.tsx HeatmapGrid.tsx KPIGauge.tsx
│       │   │   ├── layout/        Sidebar.tsx Header.tsx HierarchyBreadcrumb.tsx
│       │   │   └── common/        StatusBadge.tsx ConfirmDialog.tsx ExportButton.tsx
│       │   ├── hooks/             useWebSocket.ts useViolations.ts useCameraFeed.ts
│       │   ├── stores/            authStore.ts alertStore.ts cameraStore.ts
│       │   └── App.tsx
│       └── package.json
│
├── models/                        AI model files
│   ├── ppe/                       helmet.pt  jacket.pt  shoe.pt
│   ├── tamper/                    tamper_5class.pt
│   ├── fire/                      fire.pt  smoke.pt
│   ├── intrusion/                 intrusion.pt
│   ├── barricade/                 barricade_5class.pt
│   ├── height/                    height_scaffold.pt  height_ladder.pt  height_harness.pt
│   ├── fall/                      fall_detector.pt
│   ├── nomotion/                  nomotion.pt
│   └── lifting/                   lifting_4class.pt
│
├── k8s/                           Kubernetes manifests
│   ├── stream-ingester.yaml
│   ├── inference-engine.yaml
│   ├── alert-processor.yaml
│   ├── platform-api.yaml
│   └── web-frontend.yaml
│
├── docker-compose.yml             Development environment
└── .env.example
```

---

## 5. DATABASE SCHEMA

```prisma
// prisma/schema.prisma

generator client { provider = "prisma-client-js" }
datasource db { provider = "postgresql"; url = env("DATABASE_URL") }

// ── SITE HIERARCHY ─────────────────────────────────────────────────────────────
model Site {
  id       String  @id @default(uuid())
  name     String                           // "BPCL Bina Refinery"
  code     String  @unique                  // "BPCL-BINA"
  address  String?
  timezone String  @default("Asia/Kolkata")
  zones    Zone[]
}

model Zone {
  id        String   @id @default(uuid())
  site      Site     @relation(fields: [siteId], references: [id])
  siteId    String
  name      String                          // "Process Area 1"
  code      String                          // "PA-01"
  areas     Area[]
  cameras   Camera[]
}

model Area {
  id      String   @id @default(uuid())
  zone    Zone     @relation(fields: [zoneId], references: [id])
  zoneId  String
  name    String                            // "Reactor Block A"
  code    String
  cameras Camera[]
}

// ── CAMERAS ────────────────────────────────────────────────────────────────────
model Camera {
  id              String       @id @default(uuid())
  zone            Zone         @relation(fields: [zoneId], references: [id])
  zoneId          String
  area            Area?        @relation(fields: [areaId], references: [id])
  areaId          String?
  name            String                    // "CAM-PA01-001"
  rtspUrl         String                    // rtsp://192.168.1.10:554/stream1
  rtspUrlSub      String?                   // sub-stream URL for display
  ipAddress       String
  make            String?                   // "Axis", "Hikvision"
  model           String?
  resolutionW     Int          @default(1920)
  resolutionH     Int          @default(1080)
  fps             Int          @default(25)
  inferFps        Int          @default(10)  // inference FPS (lower than capture)
  status          CameraStatus @default(OFFLINE)
  lastSeenAt      DateTime?
  isActive        Boolean      @default(true)
  fovValidated    Boolean      @default(false)  // FR-3 SOP
  zones           CameraZone[]               // ROI zones drawn on this camera
  enabledUsecases String[]                   // which UC are active on this camera
  vaServerId      String?                    // which VA server handles this camera
  violations      Violation[]
  streamHealth    StreamHealth[]
  createdAt       DateTime     @default(now())
}

enum CameraStatus { ONLINE OFFLINE DEGRADED TAMPERING_DETECTED }

model CameraZone {
  id          String  @id @default(uuid())
  camera      Camera  @relation(fields: [cameraId], references: [id])
  cameraId    String
  name        String                        // "Entry Gate", "Work Area 1"
  usecaseType String                        // "intrusion", "ppe", "height"
  polygonJson String                        // JSON array of [x,y] pixel coords
  isActive    Boolean @default(true)
  alertRule   AlertRule?
}

// ── VIOLATIONS ─────────────────────────────────────────────────────────────────
model Violation {
  id               String            @id @default(uuid())
  camera           Camera            @relation(fields: [cameraId], references: [id])
  cameraId         String
  usecaseType      String            // "ppe", "fire", "intrusion" etc.
  subType          String?           // "helmet_missing", "scaffold_unsafe" etc.
  severity         Severity          @default(HIGH)
  confidence       Float             // model confidence 0-1
  detectedAt       DateTime          @default(now())
  screenshotPath   String?           // path on NAS
  clipPath         String?           // 10-second clip on NAS
  clipUrl          String?           // signed cloud URL
  boundingBoxes    Json?             // [{x,y,w,h,label,conf}]
  frameNumber      Int?
  status           ViolationStatus   @default(OPEN)
  acknowledgedBy   String?
  acknowledgedAt   DateTime?
  acknowledgeNote  String?
  contractorAction ContractorAction?
  notifSent        Boolean           @default(false)
  notifSentAt      DateTime?
  cloudSynced      Boolean           @default(false)
  tags             String[]
  metadata         Json?             // additional detection data
  createdAt        DateTime          @default(now())
}

enum Severity           { CRITICAL HIGH MEDIUM LOW }
enum ViolationStatus    { OPEN ACKNOWLEDGED IN_PROGRESS RESOLVED FALSE_POSITIVE }

model ContractorAction {
  id           String    @id @default(uuid())
  violation    Violation @relation(fields: [violationId], references: [id])
  violationId  String    @unique
  assignedTo   String
  actionType   ActionType
  note         String?
  beforeImgUrl String?
  afterImgUrl  String?
  completedAt  DateTime?
  createdAt    DateTime  @default(now())
}

enum ActionType { ACCEPT REJECT DEFER ESCALATE }

// ── USERS ──────────────────────────────────────────────────────────────────────
model User {
  id           String         @id @default(uuid())
  email        String         @unique
  name         String
  phone        String?
  passwordHash String
  role         UserRole
  department   String?
  isActive     Boolean        @default(true)
  twoFactorEnabled Boolean    @default(false)
  twoFactorSecret  String?
  lastLoginAt  DateTime?
  permissions  UserPermission[]
  sessions     UserSession[]
  notifications UserNotifPref?
  createdAt    DateTime       @default(now())
}

enum UserRole { ADMIN HSE_MANAGER SUPERVISOR OPERATOR CONTRACTOR VIEWER }

model UserPermission {
  id       String @id @default(uuid())
  user     User   @relation(fields: [userId], references: [id])
  userId   String
  resource String                   // "camera", "violation", "report"
  action   String                   // "view", "acknowledge", "configure"
  zoneId   String?                  // limit to specific zone
}

model UserSession {
  id          String   @id @default(uuid())
  user        User     @relation(fields: [userId], references: [id])
  userId      String
  token       String   @unique
  deviceInfo  String?
  ipAddress   String?
  expiresAt   DateTime
  createdAt   DateTime @default(now())
}

// ── ALERT RULES ────────────────────────────────────────────────────────────────
model AlertRule {
  id              String     @id @default(uuid())
  cameraZone      CameraZone? @relation(fields: [cameraZoneId], references: [id])
  cameraZoneId    String?    @unique
  usecaseType     String
  isGlobal        Boolean    @default(false)
  confidenceMin   Float      @default(0.7)
  cooldownSecs    Int        @default(30)   // min gap between alerts for same camera
  maxAlertsPerHr  Int        @default(10)
  schedule        Json?      // {"enabled": true, "hours": "06:00-22:00", "days": [1,2,3,4,5,6,7]}
  notifyRoles     String[]   // ["HSE_MANAGER", "SUPERVISOR"]
  notifyEmails    String[]
  notifyPhones    String[]
  severity        Severity   @default(HIGH)
  isActive        Boolean    @default(true)
}

// ── INFRASTRUCTURE ─────────────────────────────────────────────────────────────
model VAServer {
  id          String   @id @default(uuid())
  name        String                        // "VA-SERVER-01"
  ipAddress   String   @unique
  gpuCount    Int
  gpuModel    String
  totalVramGB Float
  status      String   @default("offline")
  lastHeartbeat DateTime?
  metrics     VAMetric[]
}

model VAMetric {
  id          String   @id @default(uuid())
  server      VAServer @relation(fields: [serverId], references: [id])
  serverId    String
  recordedAt  DateTime @default(now())
  cpuPct      Float
  ramPct      Float
  gpuPct      Float
  gpuVramPct  Float
  diskPct     Float
  tempCelsius Float
  camerasActive Int
  fps         Float
}

model StreamHealth {
  id           String   @id @default(uuid())
  camera       Camera   @relation(fields: [cameraId], references: [id])
  cameraId     String
  recordedAt   DateTime @default(now())
  isConnected  Boolean
  fps          Float
  latencyMs    Int
  droppedFrames Int     @default(0)
  bitrateMbps  Float?
}

// ── MODELS ─────────────────────────────────────────────────────────────────────
model AIModel {
  id            String      @id @default(uuid())
  usecaseType   String                           // "ppe", "fire" etc.
  subType       String?                          // "helmet", "jacket"
  version       String                           // "v1.2.0"
  fileName      String                           // "helmet_v1.2.0.pt"
  filePath      String
  fileSizeMB    Float
  framework     String      @default("yolov8")
  inputSize     Int         @default(640)
  numClasses    Int
  classNames    String[]
  mapAt50       Float?                           // validated accuracy
  precision     Float?
  recall        Float?
  f1Score       Float?
  fps           Float?                           // inference FPS on reference GPU
  status        ModelStatus @default(STAGING)
  deployedAt    DateTime?
  deployedBy    String?
  notes         String?
  createdAt     DateTime    @default(now())
}

enum ModelStatus { STAGING DEPLOYED DEPRECATED }

// ── REPORTS ────────────────────────────────────────────────────────────────────
model Report {
  id           String   @id @default(uuid())
  name         String
  generatedBy  String
  reportType   String                          // "violation_summary", "usecase_kpi", "camera_health"
  filters      Json                            // applied filters
  fileUrl      String?
  rowCount     Int
  generatedAt  DateTime @default(now())
}

// ── NOTIFICATIONS ──────────────────────────────────────────────────────────────
model UserNotifPref {
  id              String  @id @default(uuid())
  user            User    @relation(fields: [userId], references: [id])
  userId          String  @unique
  emailEnabled    Boolean @default(true)
  smsEnabled      Boolean @default(false)
  inAppEnabled    Boolean @default(true)
  criticalOnly    Boolean @default(false)
  dailyDigest     Boolean @default(true)
  digestTime      String  @default("08:00")
  mutedUsecases   String[]
  mutedZones      String[]
}

model NotificationLog {
  id           String   @id @default(uuid())
  violationId  String?
  channel      String                          // "email", "sms", "in_app"
  recipient    String
  subject      String?
  status       String                          // "sent", "failed", "pending"
  sentAt       DateTime @default(now())
  errorMsg     String?
}
```

---

## 6. SERVICE 1 — STREAM INGESTER

### `stream-ingester/rtsp_reader.py`

```python
import cv2
import asyncio
import redis.asyncio as aioredis
import numpy as np
import time, logging

class RTSPReader:
    def __init__(self, camera_id: str, rtsp_url: str, fps: int, redis: aioredis.Redis):
        self.camera_id = camera_id
        self.rtsp_url = rtsp_url
        self.target_fps = fps
        self.redis = redis
        self.cap = None
        self.running = False
        self.frame_interval = 1.0 / fps

    async def start(self):
        self.running = True
        while self.running:
            try:
                await self._read_loop()
            except Exception as e:
                logging.error(f"Camera {self.camera_id} error: {e}")
                await asyncio.sleep(5)  # reconnect delay

    async def _read_loop(self):
        self.cap = cv2.VideoCapture(self.rtsp_url, cv2.CAP_FFMPEG)
        self.cap.set(cv2.CAP_PROP_BUFFERSIZE, 2)
        
        if not self.cap.isOpened():
            await self.redis.set(f"camera:{self.camera_id}:status", "offline")
            raise ConnectionError(f"Cannot open RTSP: {self.rtsp_url}")
        
        await self.redis.set(f"camera:{self.camera_id}:status", "online")
        
        last_frame_time = 0
        consecutive_fails = 0
        
        while self.running:
            ret, frame = self.cap.read()
            if not ret:
                consecutive_fails += 1
                if consecutive_fails > 30:
                    raise ConnectionError("Too many failed reads")
                await asyncio.sleep(0.1)
                continue
            
            consecutive_fails = 0
            now = time.time()
            if now - last_frame_time < self.frame_interval:
                continue
            last_frame_time = now
            
            # Encode frame as JPEG and push to Redis Streams
            _, buf = cv2.imencode('.jpg', frame, [cv2.IMWRITE_JPEG_QUALITY, 85])
            await self.redis.xadd(
                f"stream:{self.camera_id}",
                {
                    "frame": buf.tobytes(),
                    "ts": str(now),
                    "camera_id": self.camera_id,
                    "w": str(frame.shape[1]),
                    "h": str(frame.shape[0]),
                },
                maxlen=30  # keep last 30 frames per camera
            )
        
        self.cap.release()
```

### `stream-ingester/stream_health.py`

```python
# Monitor stream health: FPS, dropped frames, camera tamper detection
# Publish health metrics to Redis every 30s
# Mark camera TAMPERING_DETECTED if tamper model flags it

class StreamHealthMonitor:
    async def check_tamper(self, frame: np.ndarray, camera_id: str) -> bool:
        """Quick tamper check: sudden blackout, blocked lens, low illumination"""
        gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
        mean_brightness = np.mean(gray)
        
        # Blackout detection
        if mean_brightness < 10:
            await self.flag_tamper(camera_id, "blackout")
            return True
        
        # Low illumination
        if mean_brightness < 25:
            await self.flag_tamper(camera_id, "low_illumination")
            return True
        
        # Frozen frame detection (compare hash with previous frame)
        frame_hash = cv2.img_hash.PHash_create().compute(frame)
        prev_hash = await self.redis.get(f"frame_hash:{camera_id}")
        if prev_hash:
            similarity = cv2.img_hash.PHash_create().compare(
                frame_hash, np.frombuffer(prev_hash, dtype=np.uint8).reshape(1, 8)
            )
            if similarity < 1:  # identical frames
                self.frozen_count[camera_id] = self.frozen_count.get(camera_id, 0) + 1
                if self.frozen_count[camera_id] > 15:
                    await self.flag_tamper(camera_id, "frozen")
                    return True
        
        await self.redis.set(f"frame_hash:{camera_id}", frame_hash.tobytes())
        return False
```

---

## 7. SERVICE 2 — INFERENCE ENGINE

### `inference-engine/model_manager.py`

```python
import torch
from ultralytics import YOLO
from typing import Dict, Optional
import logging

class ModelManager:
    def __init__(self, device: str = "cuda:0"):
        self.device = device
        self.models: Dict[str, YOLO] = {}
        
    def load_model(self, usecase: str, model_path: str, imgsz: int = 640):
        """Load and warm up a YOLOv8 model for a specific usecase"""
        if usecase in self.models:
            return
        
        model = YOLO(model_path)
        model.to(self.device)
        
        # Warm up with dummy input
        dummy = torch.zeros(1, 3, imgsz, imgsz).to(self.device)
        for _ in range(3):
            model.predict(dummy, verbose=False)
        
        self.models[usecase] = model
        logging.info(f"Loaded model for {usecase} on {self.device}")
    
    def infer(self, usecase: str, frame: np.ndarray, conf: float = 0.5, iou: float = 0.45) -> list:
        """Run inference, return list of detections"""
        if usecase not in self.models:
            return []
        
        results = self.models[usecase].predict(
            frame, conf=conf, iou=iou, verbose=False, device=self.device
        )
        
        detections = []
        for r in results:
            for box in r.boxes:
                detections.append({
                    "x": float(box.xywh[0][0]),
                    "y": float(box.xywh[0][1]),
                    "w": float(box.xywh[0][2]),
                    "h": float(box.xywh[0][3]),
                    "conf": float(box.conf[0]),
                    "class_id": int(box.cls[0]),
                    "class_name": r.names[int(box.cls[0])],
                })
        return detections
```

### `inference-engine/usecases/ppe_detector.py`

```python
class PPEDetector:
    """
    UC-01: PPE Detection
    Detects missing PPE (helmet, jacket, safety shoes) on workers.
    A violation is raised when a PERSON is detected WITHOUT required PPE.
    """
    
    REQUIRED_PPE = ["helmet", "safety_jacket", "safety_shoe"]
    VIOLATION_CLASSES = ["no_helmet", "no_jacket", "no_shoe"]
    
    def process(self, detections: list, zone_polygon: list) -> list:
        violations = []
        
        for det in detections:
            # Filter to zone polygon
            if zone_polygon and not self.point_in_polygon(det["x"], det["y"], zone_polygon):
                continue
            
            # Only raise violation if detection class is "no_*"
            if det["class_name"] in self.VIOLATION_CLASSES:
                violations.append({
                    "usecase": "ppe",
                    "sub_type": det["class_name"],
                    "confidence": det["conf"],
                    "bbox": {"x": det["x"], "y": det["y"], "w": det["w"], "h": det["h"]},
                    "severity": "HIGH",
                    "description": f"Worker detected without {det['class_name'].replace('no_', '').replace('_', ' ')}",
                })
        
        return violations
    
    def point_in_polygon(self, x: float, y: float, polygon: list) -> bool:
        """Ray-casting algorithm for point-in-polygon check"""
        n = len(polygon)
        inside = False
        px, py = x, y
        j = n - 1
        for i in range(n):
            xi, yi = polygon[i]
            xj, yj = polygon[j]
            if ((yi > py) != (yj > py)) and (px < (xj - xi) * (py - yi) / (yj - yi) + xi):
                inside = not inside
            j = i
        return inside
```

### `inference-engine/usecases/height_detector.py`

```python
class WorkAtHeightDetector:
    """
    UC-06: Working at Height — 13 sub-usecases
    Sub-1 to 4: Scaffold safety (working without harness on scaffold)
    Sub-5 to 8: Ladder/walkway safety
    Sub-9 to 13: Harness and hook compliance
    
    Uses pose estimation (YOLOv8-pose) alongside object detection.
    """
    
    SCAFFOLD_CLASSES = ["scaffold", "worker_on_scaffold", "unsafe_scaffold_work"]
    HARNESS_CLASSES = ["no_harness", "unattached_harness", "improper_harness"]
    LADDER_CLASSES = ["unsafe_ladder_use", "3point_violation"]
    
    def process(self, detections: list, pose_keypoints: list, height_threshold_px: int = 50) -> list:
        violations = []
        
        for det in detections:
            sub_type = None
            
            # Scaffold violations (sub-UC 1-4)
            if det["class_name"] in self.SCAFFOLD_CLASSES:
                sub_type = "scaffold_safety"
            
            # Harness violations (sub-UC 9-13)
            elif det["class_name"] in self.HARNESS_CLASSES:
                sub_type = "harness_compliance"
            
            # Ladder violations (sub-UC 5-8)
            elif det["class_name"] in self.LADDER_CLASSES:
                sub_type = "ladder_safety"
            
            if sub_type:
                violations.append({
                    "usecase": "height",
                    "sub_type": sub_type,
                    "confidence": det["conf"],
                    "bbox": {"x": det["x"], "y": det["y"], "w": det["w"], "h": det["h"]},
                    "severity": "CRITICAL",
                    "description": f"Working at height violation: {sub_type.replace('_', ' ')}",
                })
        
        return violations
```

### `inference-engine/usecases/fall_detector.py`

```python
class PersonFallDetector:
    """
    UC-07: Person Falling Detection
    Uses skeleton pose estimation to detect sudden orientation change
    (vertical → horizontal) indicating a fall.
    High precision critical — false alarms cause unnecessary panic.
    """
    
    def __init__(self):
        self.person_history: Dict[str, list] = {}  # track person orientation over frames
        self.fall_threshold = 0.7  # orientation change confidence
        self.min_frames = 3  # must be horizontal for N consecutive frames
    
    def process(self, pose_results: list, person_id_map: dict) -> list:
        violations = []
        
        for person_id, keypoints in person_id_map.items():
            orientation = self.compute_orientation(keypoints)
            
            history = self.person_history.get(person_id, [])
            history.append(orientation)
            if len(history) > 10:
                history = history[-10:]
            self.person_history[person_id] = history
            
            # Check for sudden horizontal orientation after being vertical
            if len(history) >= self.min_frames:
                was_vertical = history[-4] > 0.6 if len(history) >= 4 else False
                is_horizontal = all(h < 0.3 for h in history[-self.min_frames:])
                
                if was_vertical and is_horizontal:
                    violations.append({
                        "usecase": "fall",
                        "sub_type": "person_fallen",
                        "confidence": 0.92,
                        "severity": "CRITICAL",
                        "description": "Person fall detected — immediate response required",
                    })
        
        return violations
    
    def compute_orientation(self, keypoints: dict) -> float:
        """Returns 0=horizontal, 1=vertical based on shoulder-hip-knee alignment"""
        shoulder = keypoints.get("left_shoulder") or keypoints.get("right_shoulder")
        hip = keypoints.get("left_hip") or keypoints.get("right_hip")
        if not shoulder or not hip:
            return 0.5
        
        dy = abs(shoulder[1] - hip[1])
        dx = abs(shoulder[0] - hip[0])
        return dy / (dy + dx + 1e-6)
```

---

## 8. SERVICE 3 — ALERT PROCESSOR

### `alert-processor/alert_rules.py`

```python
class AlertRulesEngine:
    """
    Applies cooldown, deduplication, and threshold rules before saving a violation.
    Prevents alert fatigue from repeated detections of the same event.
    """
    
    def __init__(self, redis: aioredis.Redis, db):
        self.redis = redis
        self.db = db
    
    async def should_alert(self, camera_id: str, usecase: str, confidence: float) -> bool:
        # Get rule for this camera+usecase
        rule = await self.get_rule(camera_id, usecase)
        if not rule or not rule.isActive:
            return False
        
        # Confidence threshold
        if confidence < rule.confidenceMin:
            return False
        
        # Cooldown check (Redis TTL key)
        cooldown_key = f"cooldown:{camera_id}:{usecase}"
        if await self.redis.exists(cooldown_key):
            return False
        
        # Max alerts per hour check
        hour_key = f"alert_count:{camera_id}:{usecase}:{time.strftime('%Y%m%d%H')}"
        count = await self.redis.incr(hour_key)
        await self.redis.expire(hour_key, 3600)
        if count > rule.maxAlertsPerHr:
            return False
        
        # Schedule check
        if rule.schedule and not self.is_within_schedule(rule.schedule):
            return False
        
        # Set cooldown
        await self.redis.setex(cooldown_key, rule.cooldownSecs, "1")
        
        return True
    
    def is_within_schedule(self, schedule: dict) -> bool:
        if not schedule.get("enabled", True):
            return False
        now = datetime.now()
        day_ok = now.weekday() + 1 in schedule.get("days", list(range(1, 8)))
        if not day_ok:
            return False
        hours = schedule.get("hours", "00:00-23:59")
        start, end = hours.split("-")
        now_time = now.strftime("%H:%M")
        return start <= now_time <= end
```

### `alert-processor/clip_extractor.py`

```python
class ClipExtractor:
    """
    Extracts a 10-second video clip (5s before + 5s after violation)
    from the NAS-buffered RTSP recording using FFmpeg.
    """
    
    def __init__(self, nas_base_path: str, ffmpeg_path: str = "ffmpeg"):
        self.nas_base = nas_base_path
        self.ffmpeg = ffmpeg_path
    
    async def extract_clip(
        self,
        camera_id: str,
        violation_timestamp: float,
        violation_id: str
    ) -> Optional[str]:
        output_path = f"{self.nas_base}/clips/{violation_id}.mp4"
        
        # Calculate start time (5 seconds before violation)
        start_time = violation_timestamp - 5
        
        # Use continuous recording file on NAS
        recording_file = f"{self.nas_base}/recordings/{camera_id}/live.mp4"
        
        cmd = [
            self.ffmpeg, "-y",
            "-i", recording_file,
            "-ss", str(max(0, start_time)),
            "-t", "10",                         # 10 second clip
            "-c:v", "libx264",
            "-preset", "fast",
            "-crf", "23",
            "-vf", "scale=1280:720",            # downscale for storage
            output_path
        ]
        
        try:
            proc = await asyncio.create_subprocess_exec(
                *cmd,
                stdout=asyncio.subprocess.DEVNULL,
                stderr=asyncio.subprocess.DEVNULL
            )
            await asyncio.wait_for(proc.wait(), timeout=30)
            return output_path if proc.returncode == 0 else None
        except asyncio.TimeoutError:
            logging.error(f"FFmpeg timeout for violation {violation_id}")
            return None
```

---

## 9. SERVICE 4 — PLATFORM API

### All Express Routes:

```typescript
// auth.ts
POST   /api/auth/login                 // email+password → JWT + 2FA if enabled
POST   /api/auth/login/2fa             // verify TOTP → full JWT
POST   /api/auth/refresh               // refresh JWT
POST   /api/auth/logout
GET    /api/auth/me

// cameras.ts
GET    /api/cameras                    // list all cameras (role-filtered by zone)
POST   /api/cameras                    // add camera (ADMIN only)
PUT    /api/cameras/:id                // update camera config
GET    /api/cameras/:id/stream-url     // get authenticated RTSP URL
GET    /api/cameras/:id/health         // current stream health
GET    /api/cameras/:id/snapshot       // latest frame as JPEG
POST   /api/cameras/:id/zones          // add/update ROI zones
GET    /api/cameras/:id/zones          // list zones with polygons

// violations.ts
GET    /api/violations                 // list with filters: zone, camera, usecase, date, severity, status
GET    /api/violations/:id             // single violation with full evidence
PUT    /api/violations/:id/acknowledge // acknowledge with note
PUT    /api/violations/:id/status      // update status
GET    /api/violations/:id/clip        // signed URL for video clip
GET    /api/violations/:id/screenshot  // signed URL for screenshot
GET    /api/violations/live            // SSE stream of new violations in real-time
GET    /api/violations/stats           // counts by usecase/zone/date for charts

// alerts.ts
GET    /api/alerts/rules               // list all alert rules
POST   /api/alerts/rules               // create rule (ADMIN/HSE_MANAGER)
PUT    /api/alerts/rules/:id           // update rule
DELETE /api/alerts/rules/:id

// models.ts
GET    /api/models                     // list all AI models with status
POST   /api/models/deploy/:id          // deploy model to inference engine
POST   /api/models/rollback/:usecase   // rollback to previous version
GET    /api/models/:usecase/metrics    // accuracy metrics from last evaluation

// health.ts
GET    /api/health/va-servers          // list VA servers with CPU/GPU/RAM metrics
GET    /api/health/cameras             // camera connectivity status
GET    /api/health/inference           // inference FPS per camera
GET    /api/health/storage             // NAS usage, cloud sync status

// reports.ts
POST   /api/reports/generate           // generate report (async)
GET    /api/reports/:id/download       // download generated report
GET    /api/reports/templates          // list report templates

// contractors.ts
GET    /api/contractors/violations     // open violations assigned to contractor
PUT    /api/contractors/violations/:id/action  // accept/reject/defer
POST   /api/contractors/violations/:id/evidence  // upload evidence photo

// kpi.ts
GET    /api/kpi/summary                // overall project KPI summary
GET    /api/kpi/usecase/:type          // per-usecase: FA rate, accuracy, uptime
GET    /api/kpi/daily                  // daily violation counts by usecase
```

### Real-time with Socket.io:

```typescript
// socketServer.ts — events emitted to frontend

io.emit('violation:new', {
  id, cameraId, cameraName, zone, area,
  usecaseType, subType, severity, confidence,
  screenshotUrl, detectedAt, status
});

io.emit('camera:status', { cameraId, status, fps, latency });
io.emit('va:metrics', { serverId, cpuPct, gpuPct, ramPct, fps });
io.emit('stream:tamper', { cameraId, tamperType, detectedAt });
```

---

## 10. SERVICE 5 — WEB FRONTEND (12 Screens)

### Screen 1: Login (`Login.tsx`)
Email + password form. If 2FA enabled, show TOTP field after password verification. JWT stored in HttpOnly cookie. Redirect to LiveView on success.

### Screen 2: Live View (`LiveView.tsx`)
The primary monitoring screen. Build with these elements:
- **12-camera matrix**: Grid of live MJPEG/HLS streams. Click to expand to full-screen.
- **Bounding box overlay**: SVG overlay on each camera feed showing live detections. Boxes colour-coded by usecase (red=PPE, orange=fire, purple=height).
- **Zone overlay**: Semi-transparent polygon overlay showing configured ROI zones.
- **Violation feed**: Right sidebar with real-time alert cards (new violations appear at top, animate in). Each card: thumbnail, camera name, usecase, severity badge, time.
- **Usecase filter**: Toggle which usecases to display in real time.
- **Camera switcher**: Bottom row showing all cameras. Click to add to matrix.
- **Alert sound**: Configurable alert sound on CRITICAL violations.

```tsx
// Key implementation:
// 1. Socket.io client for real-time violation events
// 2. MJPEG stream: <img src="/api/cameras/:id/mjpeg-stream" />
//    OR HLS: <video> with hls.js for recorded stream playback
// 3. Canvas overlay for bounding boxes (draw on top of video element)
// 4. Zone polygons as SVG <polygon> elements scaled to video dimensions
// 5. Alert sound: AudioContext.playBuffer() on socket event
```

### Screen 3: Violation Dashboard (`ViolationDashboard.tsx`)
- **Hierarchy breadcrumb**: Site > Zone > Area > Camera (click to drill down)
- **Stat cards**: Total violations today / Critical / Open / Response rate
- **Violation trend chart**: 7-day bar chart by usecase. Recharts BarChart.
- **Zone heatmap**: Color-coded grid of zones by violation density
- **Usecase breakdown**: Donut chart + table showing distribution
- **Violation table**: Paginated, filterable. Columns: Time | Camera | Zone | Type | Severity | Status | Actions
- **Date range picker**: Filter by date range
- **Export button**: Generate PDF/Excel report

### Screen 4: Violation Detail (`ViolationDetail.tsx`)
- **Violation header**: Type, severity badge, camera, zone, time
- **Evidence tabs**: Screenshot tab | Video Clip tab
  - Screenshot: annotated image with bounding boxes + labels
  - Video: Video.js player for 10-second clip. Pause button defaults to violation frame.
- **Detection info**: Confidence %, bounding box coords, class name, zone
- **Timeline**: Previous violations from same camera in last 24h
- **Action panel**: Acknowledge button (with note textarea) | Assign to Contractor | Mark False Positive
- **Notification log**: Who was notified and when

### Screen 5: Camera Configuration (`CameraConfig.tsx`)
- **Camera list**: Table of all cameras with status indicator (green/red dot), zone, stream health
- **Add camera form**: Name, RTSP URL, zone assignment, FPS, enabled usecases (checkboxes)
- **Zone editor**: Interactive zone drawing tool
  - Shows latest camera snapshot as background
  - Draw polygons with click-to-add-point tool
  - Label polygon with zone name + usecase type
  - Delete zone button
  - Save zones
- **FoV validation**: Run FR-3 SOP check — validates image quality metrics

### Screen 6: Reports (`Reports.tsx`)
- **Filter panel**: Date range, Zone (multi), Camera (multi), Usecase (multi), Severity (multi), Status
- **Report types**: Violation Summary | Usecase Heatmap | Camera Uptime | False Alarm Analysis | Shift Report
- **Preview**: Table preview of filtered data (first 20 rows)
- **Export**: "Generate PDF" button | "Export Excel" button
  - PDF: header with logo, summary stats, violation table, charts
  - Excel: multi-sheet workbook (summary, detail, charts)

### Screen 7: Contractor Portal (`ContractorPortal.tsx`)
Limited access view (CONTRACTOR role):
- Shows only violations assigned to this contractor
- Each violation card: photo evidence, description, location, urgency
- Action buttons: **Accept** (task acknowledged) | **Reject** (false positive) | **Defer** (with reason)
- **Upload evidence**: Photo upload after remediation
- Filter: Open / Completed / Deferred

### Screen 8: User Management (`UserManagement.tsx`)
ADMIN only:
- User list with role badges
- Add user form: name, email, phone, role, zone access restriction, 2FA toggle
- Edit user permissions: zone-level access control
- Active sessions view: who is currently logged in (IP, device)
- Bulk CSV import of users

### Screen 9: Model Management (`ModelManagement.tsx`)
- **Per-usecase model cards**: Shows deployed version, accuracy metrics (mAP@50, Precision, Recall), deploy date
- **Version history**: List of all model versions with metrics
- **Deploy button**: Deploy a staging model to production
- **Rollback**: One-click rollback to previous version
- **Upload new model**: Drag-drop .pt file, fill version, accuracy metrics
- **Test mode**: Run model on last 100 violations to preview detections without live deployment

### Screen 10: System Health (`SystemHealth.tsx`)
Real-time infrastructure monitoring:
- **VA Server grid**: One card per server showing CPU%, GPU%, VRAM%, Disk%, Temp°C, Active cameras, Inference FPS. Colour: green ≤70%, amber 70–90%, red >90%.
- **Camera stream health**: List of all cameras with FPS, latency, connected/disconnected status. Cameras with issues highlighted.
- **Inference stats**: Per-usecase: average FPS, queue depth, last inference time
- **Storage**: NAS total/used, NAS write speed, Cloud sync status, oldest clip age
- **Alerts**: Any server or camera with degraded performance shown in red banner at top

### Screen 11: KPI Dashboard (`KPIDashboard.tsx`)
- **Project KPI cards**: Overall FA rate (false alarm/hr), System uptime %, Alert response time avg
- **Per-usecase KPI table**: 9 rows × columns: Enabled cameras | Detections today | FA rate/hr | Avg confidence | Status (meets target / below target)
- **Trend charts**: 30-day trend for each usecase (line chart, Recharts)
- **Cloud sync status**: Last sync time, pending violations to sync
- **Export KPIs**: Send to LTIM CT/CDE system via API

### Screen 12: Alert Configuration (`AlertConfig.tsx`)
- **Global thresholds**: Confidence threshold per usecase (slider 0–1)
- **Cooldown settings**: Min gap between alerts per camera per usecase
- **Notification rules**: Which roles get notified for which severity
- **Schedule**: Set active monitoring hours (e.g., 06:00–22:00 IST)
- **Email/SMS config**: SMTP settings, Twilio credentials
- **Test notification**: Send test alert to verify delivery

---

## 11. FRONTEND REAL-TIME LOGIC

### useWebSocket.ts

```typescript
import { io, Socket } from 'socket.io-client';
import { useEffect, useRef } from 'react';
import { useAlertStore } from '../stores/alertStore';

export function useWebSocket() {
  const socket = useRef<Socket | null>(null);
  const { addViolation, updateCameraStatus, updateVAMetrics } = useAlertStore();
  
  useEffect(() => {
    socket.current = io(import.meta.env.VITE_API_URL, {
      auth: { token: localStorage.getItem('token') }
    });
    
    socket.current.on('violation:new', (v) => {
      addViolation(v);
      
      // Play alert sound for CRITICAL violations
      if (v.severity === 'CRITICAL') {
        new Audio('/sounds/critical-alert.mp3').play().catch(() => {});
      }
      
      // Show browser notification if tab not focused
      if (document.hidden && Notification.permission === 'granted') {
        new Notification(`${v.severity} Alert — ${v.cameraName}`, {
          body: `${v.usecaseType}: ${v.subType}`,
          icon: v.screenshotUrl,
        });
      }
    });
    
    socket.current.on('camera:status', updateCameraStatus);
    socket.current.on('va:metrics', updateVAMetrics);
    socket.current.on('stream:tamper', (d) => {
      addViolation({ ...d, usecaseType: 'tamper', severity: 'HIGH' });
    });
    
    return () => socket.current?.disconnect();
  }, []);
}
```

### Live Camera Feed (`CameraFeed.tsx`)

```tsx
// Strategy: use MJPEG stream for live view (server pushes JPEG frames as multipart)
// OR use HLS for recorded playback
// Overlay Canvas for bounding boxes (updated via Socket.io)

export function CameraFeed({ cameraId, showBboxes = true }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const latestDetections = useAlertStore(s => s.detections[cameraId] || []);
  
  // Draw bounding boxes on canvas overlay
  useEffect(() => {
    const canvas = canvasRef.current;
    const img = imgRef.current;
    if (!canvas || !img || !showBboxes) return;
    
    canvas.width = img.offsetWidth;
    canvas.height = img.offsetHeight;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    const scaleX = canvas.width / (img.naturalWidth || 1920);
    const scaleY = canvas.height / (img.naturalHeight || 1080);
    
    const COLORS: Record<string, string> = {
      ppe: '#E74C3C', fire: '#E67E22', intrusion: '#8E44AD',
      height: '#2980B9', fall: '#C0392B', tamper: '#F39C12',
      barricade: '#D35400', nomotion: '#7F8C8D', lifting: '#1ABC9C',
    };
    
    for (const det of latestDetections) {
      const color = COLORS[det.usecase] || '#E74C3C';
      const x = det.bbox.x * scaleX;
      const y = det.bbox.y * scaleY;
      const w = det.bbox.w * scaleX;
      const h = det.bbox.h * scaleY;
      
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.strokeRect(x - w/2, y - h/2, w, h);
      
      ctx.fillStyle = color;
      ctx.font = 'bold 11px Calibri';
      ctx.fillRect(x - w/2, y - h/2 - 18, ctx.measureText(det.label).width + 8, 18);
      ctx.fillStyle = '#fff';
      ctx.fillText(`${det.label} ${(det.conf*100).toFixed(0)}%`, x - w/2 + 4, y - h/2 - 4);
    }
  }, [latestDetections]);
  
  return (
    <div style={{ position: 'relative', width: '100%', aspectRatio: '16/9', background: '#000' }}>
      <img
        ref={imgRef}
        src={`${import.meta.env.VITE_API_URL}/api/cameras/${cameraId}/mjpeg`}
        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
        alt={`Camera ${cameraId}`}
      />
      <canvas
        ref={canvasRef}
        style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', pointerEvents: 'none' }}
      />
    </div>
  );
}
```

---

## 12. REPORT GENERATION

### Excel Violation Report (`reportBuilder.ts`)

```typescript
export async function buildViolationReport(filters: ReportFilters): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  
  // Sheet 1: Summary
  const ws1 = wb.addWorksheet('Summary');
  // KPI cards: total violations, by severity, by usecase, response rate
  
  // Sheet 2: Detail
  const ws2 = wb.addWorksheet('Violation Detail');
  ws2.addRow(['ID', 'Date/Time', 'Camera', 'Zone', 'Area', 'Usecase', 'Sub-Type',
              'Severity', 'Confidence', 'Status', 'Acknowledged By', 'Response Time (min)']);
  
  const violations = await loadViolations(filters);
  for (const v of violations) {
    const row = ws2.addRow([v.id, v.detectedAt, v.camera.name, v.camera.zone.name,
                            v.camera.area?.name, v.usecaseType, v.subType,
                            v.severity, (v.confidence * 100).toFixed(1) + '%',
                            v.status, v.acknowledgedBy, responseTimeMin(v)]);
    
    // Colour severity cells
    const severityColors = { CRITICAL: 'FFC7CE', HIGH: 'FFEB9C', MEDIUM: 'C6EFCE', LOW: 'DDEBF7' };
    row.getCell(8).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: severityColors[v.severity] }};
  }
  
  // Sheet 3: Pivot by Usecase + Zone
  // Sheet 4: Charts (violation trend)
  
  return await wb.xlsx.writeBuffer() as Buffer;
}
```

---

## 13. ENVIRONMENT CONFIGURATION

```env
# All services
DATABASE_URL="postgresql://dsms:pass@localhost:5432/visionnxt"
REDIS_URL="redis://localhost:6379"

# inference-engine
CUDA_DEVICE="cuda:0"
MODELS_PATH="/app/models"
INFERENCE_BATCH_SIZE=1
YOLO_CONFIDENCE_DEFAULT=0.6
YOLO_IOU=0.45

# stream-ingester
RTSP_TIMEOUT_SECS=10
RECONNECT_DELAY_SECS=5
FRAME_BUFFER_SIZE=30
INFER_FPS_DEFAULT=10

# alert-processor
NAS_BASE_PATH="/mnt/nas"
CLOUD_S3_BUCKET="visionnxt-clips"
CLIP_DURATION_SECS=10
CLIP_PRE_SECS=5

# platform-api
JWT_SECRET="min-32-char-secret"
JWT_EXPIRES_IN="8h"
SMTP_HOST="smtp.gmail.com"
SMTP_USER="alerts@dsms.io"
SMTP_PASS="app-password"
TWILIO_SID="ACxxx"
TWILIO_TOKEN="xxx"
TWILIO_FROM="+91XXXXXXXXXX"

# web-frontend (Vite)
VITE_API_URL="http://localhost:3001"
VITE_WS_URL="ws://localhost:3001"
```

---

## 14. KUBERNETES DEPLOYMENT

```yaml
# k8s/inference-engine.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: inference-engine
spec:
  replicas: 4               # 4 worker pods, one per GPU group
  selector:
    matchLabels:
      app: inference-engine
  template:
    spec:
      containers:
      - name: inference-engine
        image: visionnxt/inference-engine:latest
        resources:
          limits:
            nvidia.com/gpu: 2   # 2 GPUs per pod
            memory: "16Gi"
            cpu: "4"
        env:
        - name: CUDA_DEVICE
          value: "cuda:0,cuda:1"
        volumeMounts:
        - name: models
          mountPath: /app/models
      volumes:
      - name: models
        persistentVolumeClaim:
          claimName: models-pvc
```

---

## 15. BUILD SEQUENCE (execute in order)

```
PHASE 1 — FOUNDATION
 1.  Docker + docker-compose.yml setup (PostgreSQL, Redis, NAS mock)
 2.  Prisma schema + migrate dev
 3.  Platform API skeleton (Express + auth routes + JWT)
 4.  Seed database: 1 site, 3 zones, 10 cameras, 5 users with roles

PHASE 2 — AI INFERENCE LAYER
 5.  model_manager.py — YOLOv8 load + warm-up + inference
 6.  zone_filter.py — polygon ROI + point-in-polygon
 7.  All 9 usecase detectors (ppe, tamper, fire, intrusion, barricade, height, fall, nomotion, lifting)
 8.  inference_worker.py — reads frames from Redis, runs all enabled models, writes detections
 9.  nms_processor.py — deduplication + NMS across models
10.  Test inference worker with mock frames + pre-trained YOLOv8n model

PHASE 3 — STREAM PIPELINE
11.  rtsp_reader.py — RTSP → OpenCV → Redis Streams
12.  stream_health.py — tamper detection (blackout, frozen, low illumination)
13.  frame_publisher.py — frame metadata + JPEG bytes to Redis
14.  Test stream ingester with rtsp://wowzaec2demo.streamlock.net/vod/mp4:BigBuckBunny.mp4 (demo stream)

PHASE 4 — ALERT PROCESSING
15.  alert_rules.py — cooldown, max/hr, schedule, confidence threshold
16.  violation_saver.py — save violation + bboxes to PostgreSQL
17.  screenshot_saver.py — save annotated frame to NAS
18.  clip_extractor.py — FFmpeg 10-second clip from NAS recording
19.  notifier.py — email + SMS notification dispatch
20.  ws_broadcaster.py — Socket.io broadcast on new violation
21.  cloud_publisher.py — push to cloud DB + S3 (optional)

PHASE 5 — PLATFORM API
22.  All 12 route files (cameras, violations, users, models, zones, alerts, reports, health, contractors, kpi, clips, auth)
24.  RBAC middleware — restrict by role + zone
25.  MJPEG proxy endpoint — relay RTSP as MJPEG for browser
26.  Report builder — Excel + PDF generation (exceljs + pdfkit)
27.  Socket.io server — broadcast violations, metrics

PHASE 6 — FRONTEND
28.  React app scaffold + routing + Zustand stores + Socket.io client
29.  Login screen + JWT handling + 2FA flow
30.  LiveView — 12-camera matrix + MJPEG feeds + bounding box canvas
31.  ViolationDashboard — hierarchy, stats, charts, table, filters
32.  ViolationDetail — evidence viewer + video player + action panel
33.  CameraConfig — camera list + zone polygon editor (canvas drawing)
34.  Reports — filter panel + preview + export
35.  ContractorPortal — limited violation list + accept/reject/upload
36.  UserManagement — user list + add/edit + sessions
37.  ModelManagement — version cards + deploy + rollback
38.  SystemHealth — VA server grid + camera status + inference stats
39.  KPIDashboard — KPI cards + per-usecase table + trend charts
40.  AlertConfig — thresholds + notifications + schedule

PHASE 7 — INTEGRATION & HARDENING
41.  End-to-end test: demo RTSP → inference → violation → dashboard
42.  Alert notification test: trigger CRITICAL violation → verify email + SMS
43.  Video clip test: verify FFmpeg extraction + playback in browser
44.  Load test: 16 camera streams × 10 FPS = 160 frames/sec → verify GPU handles
45.  Kubernetes manifests + Helm chart
```

---

## 16. DEMO MODE (build this for development/testing)

Since you won't have real RTSP cameras during development, build a **Demo Stream Generator**:

```python
# tools/demo_stream_generator.py
# Reads a sample MP4 file in loop and serves as fake RTSP stream
# OR injects pre-annotated frames directly into Redis Streams

# Also provides: demo_violation_injector.py
# Randomly generates realistic violations and injects into Redis
# Simulates 16 cameras with mixed usecase violations
# Rate: 1-3 violations per minute per camera

DEMO_VIOLATIONS = [
    {"camera": "cam-001", "usecase": "ppe", "subType": "no_helmet", "conf": 0.87},
    {"camera": "cam-003", "usecase": "fire", "subType": "fire_visible", "conf": 0.91},
    {"camera": "cam-007", "usecase": "height", "subType": "harness_compliance", "conf": 0.83},
    # ... 20 violation types for demo
]
```

---

## 17. CRITICAL IMPLEMENTATION NOTES

1. **RTSP reconnection**: IP cameras drop connections. Implement exponential backoff (5s, 10s, 30s, 60s) with maximum retry limit. Mark camera OFFLINE after 60s, trigger notification to admin.

2. **GPU memory management**: YOLOv8 models share GPU memory. Load only usecases enabled for the cameras assigned to this VA server. Use `torch.cuda.empty_cache()` on model unload.

3. **Frame queue backpressure**: If inference queue depth > 100 frames, drop oldest frames (not newest). Better to skip a frame than delay real-time alerting.

4. **Bounding box coordinate normalisation**: YOLOv8 returns normalised 0–1 coordinates. The frontend must multiply by the actual pixel dimensions of the displayed video element (not the original resolution).

5. **Video clip synchronisation**: NAS continuous recording must start BEFORE inference to ensure the 5-second pre-violation footage exists. Use `ffmpeg -f rtsp -i ... -c copy -f segment recording_%03d.mp4` for continuous segmented recording.

6. **2FA implementation**: Use `speakeasy` library (TOTP). QR code via `qrcode` library. Store `twoFactorSecret` encrypted in DB. 2FA is optional per user, enabled by admin.

7. **Zone polygon scaling**: Camera zones are stored as pixel coordinates relative to the camera's native resolution (e.g. 1920×1080). When displaying on a smaller video element, scale: `display_x = stored_x * (display_width / 1920)`.

8. **False alarm management**: The `maxAlertsPerHr` rule is critical. Without it, a single misconfigured camera can flood the system. Default: max 10 alerts/hr per camera per usecase.

9. **Contractor portal isolation**: Contractor users must only see violations assigned to them. Apply WHERE `assignedTo = contractor.id` at the database level, not just the frontend.

10. **MJPEG proxy performance**: The MJPEG endpoint proxies RTSP via OpenCV on the server and pushes JPEG multipart to browser. Limit to 5 FPS for display. For 12 cameras simultaneously, this is 60 JPEG/sec — ensure server has adequate bandwidth.

---

*This is the complete single-document build prompt for VisionNxt DSMS-Camera. Pass this to Claude Code and execute all 45 steps in sequence. Use the Demo Mode (Step 44) during development since real RTSP cameras and GPU hardware are not available in the development environment.*
