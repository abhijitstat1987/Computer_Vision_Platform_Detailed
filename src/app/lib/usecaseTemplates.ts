// Complete templates for all 9 usecases and 36 sub-usecases

export interface UsecaseTemplate {
  id: string;
  name: string;
  category: string;
  description: string;
  icon: string;
  color: string;
  thumbnailImage: string;
  demoVideo?: string;
  subUsecases: SubUsecase[];
  defaultConfig: {
    confidenceThreshold: number;
    cooldownSecs: number;
    maxAlertsPerHour: number;
    severity: string;
    notificationChannels: string[];
  };
  modelConfig: {
    modelType: string;
    inputSize: number;
    batchSize: number;
    fpsCap: number;
  };
  zoneTemplate?: {
    type: 'polygon' | 'line' | 'full-frame';
    defaultPoints?: number[][];
  };
}

export interface SubUsecase {
  id: string;
  name: string;
  description: string;
  detectionLogic: string;
  alertMessage: string;
  exampleImage?: string;
}

export const usecaseTemplates: UsecaseTemplate[] = [
  {
    id: 'ppe',
    name: 'PPE Detection',
    category: 'Personal Safety',
    description: 'Detect missing personal protective equipment',
    icon: 'hard-hat',
    color: '#E74C3C',
    thumbnailImage: 'https://images.unsplash.com/photo-1566085351395-42ad61f72165?w=800&q=80',
    demoVideo: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4',
    subUsecases: [
      {
        id: 'no_helmet',
        name: 'No Helmet',
        description: 'Worker not wearing safety helmet',
        detectionLogic: 'Person detected without helmet in work zone',
        alertMessage: 'Worker detected without safety helmet in {zone}',
        exampleImage: 'https://images.unsplash.com/photo-1762073574572-31cf6d0ebba4?w=800&q=80'
      },
      {
        id: 'no_jacket',
        name: 'No Safety Jacket',
        description: 'Worker not wearing high-visibility jacket',
        detectionLogic: 'Person detected without reflective jacket',
        alertMessage: 'Worker detected without safety jacket in {zone}',
        exampleImage: 'https://images.unsplash.com/photo-1622057655812-668d0c737144?w=800&q=80'
      },
      {
        id: 'no_shoe',
        name: 'No Safety Shoes',
        description: 'Worker not wearing safety footwear',
        detectionLogic: 'Person detected without safety shoes',
        alertMessage: 'Worker detected without safety shoes in {zone}',
        exampleImage: 'https://images.unsplash.com/photo-1566085351395-42ad61f72165?w=800&q=80'
      }
    ],
    defaultConfig: {
      confidenceThreshold: 0.75,
      cooldownSecs: 30,
      maxAlertsPerHour: 10,
      severity: 'HIGH',
      notificationChannels: ['email', 'sms', 'dashboard']
    },
    modelConfig: {
      modelType: 'yolov8-detection',
      inputSize: 640,
      batchSize: 1,
      fpsCap: 10
    },
    zoneTemplate: {
      type: 'polygon',
      defaultPoints: [[20, 30], [80, 30], [80, 80], [20, 80]]
    }
  },
  {
    id: 'fire',
    name: 'Fire & Smoke Detection',
    category: 'Emergency',
    description: 'Detect fire and smoke in real-time',
    icon: 'flame',
    color: '#E67E22',
    thumbnailImage: 'https://images.unsplash.com/photo-1729339425578-8b34bbad0e1c?w=800&q=80',
    demoVideo: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4',
    subUsecases: [
      {
        id: 'fire_visible',
        name: 'Visible Flame',
        description: 'Active fire detected',
        detectionLogic: 'Flame pattern detected with temporal persistence',
        alertMessage: 'FIRE DETECTED in {zone} - Immediate evacuation required',
        exampleImage: 'https://images.unsplash.com/photo-1525267219888-bb077b8792cc?w=800&q=80'
      },
      {
        id: 'smoke_detected',
        name: 'Smoke Presence',
        description: 'Smoke cloud detected',
        detectionLogic: 'Smoke pattern detected for 3+ consecutive frames',
        alertMessage: 'Smoke detected in {zone} - Investigate immediately',
        exampleImage: 'https://images.unsplash.com/photo-1611431936161-abe8f54fc908?w=800&q=80'
      }
    ],
    defaultConfig: {
      confidenceThreshold: 0.8,
      cooldownSecs: 10,
      maxAlertsPerHour: 50,
      severity: 'CRITICAL',
      notificationChannels: ['email', 'sms', 'dashboard', 'alarm']
    },
    modelConfig: {
      modelType: 'yolov8-detection',
      inputSize: 640,
      batchSize: 1,
      fpsCap: 15
    },
    zoneTemplate: {
      type: 'full-frame'
    }
  },
  {
    id: 'intrusion',
    name: 'Intrusion Detection',
    category: 'Access Control',
    description: 'Detect unauthorized entry into restricted zones',
    icon: 'user-x',
    color: '#8E44AD',
    thumbnailImage: 'https://images.unsplash.com/photo-1744301062790-e0d90a7ceced?w=800&q=80',
    demoVideo: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerJoyrides.mp4',
    subUsecases: [
      {
        id: 'confined_space',
        name: 'Confined Space Entry',
        description: 'Unauthorized entry into confined space',
        detectionLogic: 'Person crossing into defined confined space zone',
        alertMessage: 'Unauthorized confined space entry detected in {zone}'
      },
      {
        id: 'excavation_crossing',
        name: 'Excavation Crossing',
        description: 'Person entering excavation area',
        detectionLogic: 'Person detected in excavation perimeter',
        alertMessage: 'Person detected in excavation zone {zone}'
      }
    ],
    defaultConfig: {
      confidenceThreshold: 0.85,
      cooldownSecs: 20,
      maxAlertsPerHour: 15,
      severity: 'HIGH',
      notificationChannels: ['email', 'sms', 'dashboard']
    },
    modelConfig: {
      modelType: 'yolov8-detection',
      inputSize: 640,
      batchSize: 1,
      fpsCap: 10
    },
    zoneTemplate: {
      type: 'polygon'
    }
  },
  {
    id: 'height',
    name: 'Working at Height',
    category: 'Fall Prevention',
    description: 'Monitor safety compliance for elevated work',
    icon: 'triangle-alert',
    color: '#2980B9',
    thumbnailImage: 'https://images.unsplash.com/photo-1681812508855-f7b04fefcd83?w=800&q=80',
    demoVideo: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerMeltdowns.mp4',
    subUsecases: [
      {
        id: 'scaffold_unsafe_1',
        name: 'Scaffold - No Harness',
        description: 'Worker on scaffold without harness',
        detectionLogic: 'Person on scaffold >2m without harness detected',
        alertMessage: 'Worker on scaffold without harness in {zone}'
      },
      {
        id: 'scaffold_unsafe_2',
        name: 'Scaffold - Unattached Hook',
        description: 'Harness hook not attached',
        detectionLogic: 'Harness detected but hook not connected',
        alertMessage: 'Harness hook not attached on scaffold in {zone}'
      },
      {
        id: 'scaffold_unsafe_3',
        name: 'Scaffold - Guardrail Missing',
        description: 'Scaffold missing protective guardrail',
        detectionLogic: 'Scaffold edge without guardrail detected',
        alertMessage: 'Scaffold guardrail missing in {zone}'
      },
      {
        id: 'scaffold_unsafe_4',
        name: 'Scaffold - Overloading',
        description: 'Too many workers on scaffold platform',
        detectionLogic: 'Person count exceeds scaffold capacity',
        alertMessage: 'Scaffold overloading detected in {zone}'
      },
      {
        id: 'ladder_unsafe_1',
        name: 'Ladder - 3-Point Contact Violation',
        description: 'Worker not maintaining 3-point contact',
        detectionLogic: 'Ladder climb without 3-point contact',
        alertMessage: '3-point contact violation on ladder in {zone}'
      },
      {
        id: 'ladder_unsafe_2',
        name: 'Ladder - Improper Angle',
        description: 'Ladder at unsafe angle',
        detectionLogic: 'Ladder angle outside 75±5 degrees',
        alertMessage: 'Ladder at unsafe angle in {zone}'
      },
      {
        id: 'ladder_unsafe_3',
        name: 'Ladder - Top 3 Rungs',
        description: 'Worker standing on top 3 rungs',
        detectionLogic: 'Person detected on top 3 rungs of ladder',
        alertMessage: 'Worker on top 3 rungs of ladder in {zone}'
      },
      {
        id: 'ladder_unsafe_4',
        name: 'Ladder - Carrying Load',
        description: 'Worker carrying heavy load on ladder',
        detectionLogic: 'Object carried while climbing ladder',
        alertMessage: 'Worker carrying load on ladder in {zone}'
      },
      {
        id: 'harness_1',
        name: 'No Harness',
        description: 'Worker at height without harness',
        detectionLogic: 'Person at height >2m without harness',
        alertMessage: 'Worker at height without harness in {zone}'
      },
      {
        id: 'harness_2',
        name: 'Improper Harness Fit',
        description: 'Harness not properly fitted',
        detectionLogic: 'Harness detected with loose straps',
        alertMessage: 'Improper harness fit detected in {zone}'
      },
      {
        id: 'harness_3',
        name: 'Hook Not Connected',
        description: 'Safety hook not attached to anchor',
        detectionLogic: 'Harness hook detected but not connected',
        alertMessage: 'Safety hook not connected in {zone}'
      },
      {
        id: 'harness_4',
        name: 'Wrong Anchor Point',
        description: 'Hook attached to non-approved anchor',
        detectionLogic: 'Hook connected to unapproved anchor point',
        alertMessage: 'Wrong anchor point used in {zone}'
      },
      {
        id: 'harness_5',
        name: 'Damaged Equipment',
        description: 'Visible damage to harness or lanyard',
        detectionLogic: 'Damaged harness/lanyard detected',
        alertMessage: 'Damaged fall protection equipment in {zone}'
      }
    ],
    defaultConfig: {
      confidenceThreshold: 0.75,
      cooldownSecs: 30,
      maxAlertsPerHour: 12,
      severity: 'CRITICAL',
      notificationChannels: ['email', 'sms', 'dashboard']
    },
    modelConfig: {
      modelType: 'yolov8-pose',
      inputSize: 640,
      batchSize: 1,
      fpsCap: 10
    }
  },
  {
    id: 'fall',
    name: 'Person Falling',
    category: 'Emergency',
    description: 'Detect worker falls in real-time',
    icon: 'user-round-x',
    color: '#C0392B',
    thumbnailImage: 'https://images.unsplash.com/photo-1594581835488-0b95b8b0bacd?w=800&q=80',
    demoVideo: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/Sintel.mp4',
    subUsecases: [
      {
        id: 'fall_detected',
        name: 'Fall from Height',
        description: 'Person falling or fallen detected',
        detectionLogic: 'Sudden orientation change from vertical to horizontal',
        alertMessage: 'PERSON FALL DETECTED in {zone} - Emergency response required'
      }
    ],
    defaultConfig: {
      confidenceThreshold: 0.9,
      cooldownSecs: 5,
      maxAlertsPerHour: 100,
      severity: 'CRITICAL',
      notificationChannels: ['email', 'sms', 'dashboard', 'alarm']
    },
    modelConfig: {
      modelType: 'yolov8-pose',
      inputSize: 640,
      batchSize: 1,
      fpsCap: 15
    }
  },
  {
    id: 'tamper',
    name: 'Camera Tampering',
    category: 'System Security',
    description: 'Detect camera obstruction or manipulation',
    icon: 'camera-off',
    color: '#F39C12',
    thumbnailImage: 'https://images.unsplash.com/photo-1726731782158-fcf6822b6ca4?w=800&q=80',
    demoVideo: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/SubaruOutbackOnStreetAndDirt.mp4',
    subUsecases: [
      {
        id: 'blackout',
        name: 'Camera Blackout',
        description: 'Complete loss of video signal',
        detectionLogic: 'Mean brightness < 10 for 5+ frames',
        alertMessage: 'Camera blackout detected - {camera}'
      },
      {
        id: 'blocked_lens',
        name: 'Blocked Lens',
        description: 'Lens physically obstructed',
        detectionLogic: 'Hand/object blocking lens detected',
        alertMessage: 'Camera lens blocked - {camera}'
      },
      {
        id: 'low_illumination',
        name: 'Low Illumination',
        description: 'Insufficient lighting for detection',
        detectionLogic: 'Mean brightness < 25 for 30+ frames',
        alertMessage: 'Low illumination detected - {camera}'
      },
      {
        id: 'frozen_frame',
        name: 'Frozen Frame',
        description: 'Video feed frozen or stuck',
        detectionLogic: 'Identical frames for 15+ consecutive reads',
        alertMessage: 'Camera frozen - {camera}'
      },
      {
        id: 'camera_moved',
        name: 'Camera Position Changed',
        description: 'Camera physically moved or rotated',
        detectionLogic: 'Background template mismatch >40%',
        alertMessage: 'Camera position changed - {camera}'
      }
    ],
    defaultConfig: {
      confidenceThreshold: 0.85,
      cooldownSecs: 60,
      maxAlertsPerHour: 5,
      severity: 'HIGH',
      notificationChannels: ['email', 'dashboard']
    },
    modelConfig: {
      modelType: 'image-analysis',
      inputSize: 640,
      batchSize: 1,
      fpsCap: 5
    }
  },
  {
    id: 'barricade',
    name: 'Barricade Absence',
    category: 'Work Zone Safety',
    description: 'Detect missing safety barricades',
    icon: 'construction',
    color: '#D35400',
    thumbnailImage: 'https://images.unsplash.com/photo-1652211955967-99c892925469?w=800&q=80',
    demoVideo: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4',
    subUsecases: [
      {
        id: 'excavation_unprotected',
        name: 'Excavation Unprotected',
        description: 'Excavation without barricade',
        detectionLogic: 'Excavation area without barricade detected',
        alertMessage: 'Unprotected excavation detected in {zone}'
      },
      {
        id: 'lifting_zone',
        name: 'Lifting Zone Unbarricaded',
        description: 'Crane/lift operation without barrier',
        detectionLogic: 'Active lifting without perimeter barricade',
        alertMessage: 'Lifting zone not barricaded in {zone}'
      },
      {
        id: 'handrail_missing',
        name: 'Missing Handrail',
        description: 'Elevated platform without handrail',
        detectionLogic: 'Platform edge without handrail detected',
        alertMessage: 'Missing handrail detected in {zone}'
      },
      {
        id: 'grating_missing',
        name: 'Missing Grating',
        description: 'Floor grating removed or missing',
        detectionLogic: 'Open floor area without grating',
        alertMessage: 'Missing floor grating in {zone}'
      },
      {
        id: 'floor_opening',
        name: 'Unprotected Floor Opening',
        description: 'Floor opening without cover or barrier',
        detectionLogic: 'Floor opening without protection detected',
        alertMessage: 'Unprotected floor opening in {zone}'
      }
    ],
    defaultConfig: {
      confidenceThreshold: 0.75,
      cooldownSecs: 120,
      maxAlertsPerHour: 8,
      severity: 'HIGH',
      notificationChannels: ['email', 'dashboard']
    },
    modelConfig: {
      modelType: 'yolov8-detection',
      inputSize: 640,
      batchSize: 1,
      fpsCap: 5
    }
  },
  {
    id: 'nomotion',
    name: 'No Motion Detection',
    category: 'Medical Emergency',
    description: 'Detect unconscious or collapsed workers',
    icon: 'pause',
    color: '#7F8C8D',
    thumbnailImage: 'https://images.unsplash.com/photo-1651525670114-2b8117390b28?w=800&q=80',
    demoVideo: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4',
    subUsecases: [
      {
        id: 'unconscious_worker',
        name: 'Unconscious Worker',
        description: 'Worker motionless for extended period',
        detectionLogic: 'Person horizontal with no motion for 30+ seconds',
        alertMessage: 'Unconscious worker detected in {zone} - Medical emergency'
      }
    ],
    defaultConfig: {
      confidenceThreshold: 0.85,
      cooldownSecs: 10,
      maxAlertsPerHour: 50,
      severity: 'CRITICAL',
      notificationChannels: ['email', 'sms', 'dashboard', 'alarm']
    },
    modelConfig: {
      modelType: 'yolov8-pose',
      inputSize: 640,
      batchSize: 1,
      fpsCap: 10
    }
  },
  {
    id: 'lifting',
    name: 'Lifting Safety',
    category: 'Heavy Equipment',
    description: 'Monitor crane and lifting operations',
    icon: 'package',
    color: '#1ABC9C',
    thumbnailImage: 'https://images.unsplash.com/photo-1581091212991-8891c7d4bd9b?w=800&q=80',
    demoVideo: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4',
    subUsecases: [
      {
        id: 'lift_zone_intrusion',
        name: 'Lift Zone Intrusion',
        description: 'Person in active lifting zone',
        detectionLogic: 'Person detected under suspended load',
        alertMessage: 'Person in lifting zone - {zone}'
      },
      {
        id: 'lift_barricade_absent',
        name: 'Barricade Absent',
        description: 'Lifting operation without barriers',
        detectionLogic: 'Active lift without perimeter protection',
        alertMessage: 'Lifting barricade absent in {zone}'
      },
      {
        id: 'lift_positioning',
        name: 'Unsafe Worker Positioning',
        description: 'Worker too close to load',
        detectionLogic: 'Worker within 2m of suspended load',
        alertMessage: 'Unsafe worker positioning near lift in {zone}'
      },
      {
        id: 'lift_path_obstruction',
        name: 'Path Obstruction',
        description: 'Objects blocking lift path',
        detectionLogic: 'Obstruction detected in crane swing radius',
        alertMessage: 'Lift path obstruction in {zone}'
      }
    ],
    defaultConfig: {
      confidenceThreshold: 0.75,
      cooldownSecs: 30,
      maxAlertsPerHour: 15,
      severity: 'HIGH',
      notificationChannels: ['email', 'sms', 'dashboard']
    },
    modelConfig: {
      modelType: 'yolov8-detection',
      inputSize: 640,
      batchSize: 1,
      fpsCap: 10
    }
  }
];

export const getTemplateById = (id: string) => usecaseTemplates.find(t => t.id === id);
export const getTemplatesByCategory = (category: string) =>
  usecaseTemplates.filter(t => t.category === category);
export const getAllCategories = () =>
  [...new Set(usecaseTemplates.map(t => t.category))];
