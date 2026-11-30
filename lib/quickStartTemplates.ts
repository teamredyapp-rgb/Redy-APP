export interface QuickStartExercise {
  exId:   string;
  name:   string;
  muscle: string;
  sets:   number;
}

export interface QuickStartTemplate {
  id:        string;
  name:      string;
  color:     string;
  icon:      string;
  muscle:    string;
  duration:  string;
  exercises: QuickStartExercise[];
}

export const QUICK_START_TEMPLATES: QuickStartTemplate[] = [
  {
    id: 'qs-chest', name: 'Chest & Triceps',
    color: '#ef4444', icon: 'body-outline', muscle: 'Chest · Triceps', duration: '~50 min',
    exercises: [
      { exId: 'c22', name: 'Incline Chest Press',       muscle: 'Chest',     sets: 2 },
      { exId: 'c3',  name: 'Cable Fly',                 muscle: 'Chest',     sets: 2 },
      { exId: 's9',  name: 'Shoulder Machine Press',    muscle: 'Shoulders', sets: 2 },
      { exId: 's3',  name: 'Side Lateral Raise',        muscle: 'Shoulders', sets: 2 },
      { exId: 'a8',  name: 'Tricep Pushdown',           muscle: 'Arms',      sets: 1 },
      { exId: 'a10', name: 'Overhead Tricep Extension', muscle: 'Arms',      sets: 1 },
    ],
  },
  {
    id: 'qs-back', name: 'Back & Biceps',
    color: '#3ecf8e', icon: 'fitness-outline', muscle: 'Back · Biceps', duration: '~50 min',
    exercises: [
      { exId: 'b3',  name: 'Lat Pulldown',        muscle: 'Back',      sets: 2 },
      { exId: 'b5',  name: 'Chest Supported Row', muscle: 'Back',      sets: 2 },
      { exId: 'a3',  name: 'Preacher Curl',        muscle: 'Arms',      sets: 2 },
      { exId: 'a2',  name: 'Hammer Curl',          muscle: 'Arms',      sets: 2 },
      { exId: 's19', name: 'Rear Delt Fly',        muscle: 'Shoulders', sets: 2 },
    ],
  },
  {
    id: 'qs-shoulders', name: 'Shoulders',
    color: '#4a90e2', icon: 'barbell-outline', muscle: 'Shoulders', duration: '~45 min',
    exercises: [
      { exId: 's2',  name: 'Overhead Press',     muscle: 'Shoulders', sets: 2 },
      { exId: 's3',  name: 'Side Lateral Raise', muscle: 'Shoulders', sets: 2 },
      { exId: 's17', name: 'Front Raise',        muscle: 'Shoulders', sets: 2 },
      { exId: 's5',  name: 'Rear Delt Fly',      muscle: 'Shoulders', sets: 2 },
      { exId: 's21', name: 'Face Pull',          muscle: 'Shoulders', sets: 2 },
    ],
  },
  {
    id: 'qs-legs', name: 'Legs',
    color: '#c084fc', icon: 'walk-outline', muscle: 'Quads · Hams · Glutes', duration: '~60 min',
    exercises: [
      { exId: 'l9',  name: 'Leg Extension',         muscle: 'Legs', sets: 2 },
      { exId: 'l18', name: 'Leg Curl',              muscle: 'Legs', sets: 2 },
      { exId: 'l4',  name: 'Leg Press',             muscle: 'Legs', sets: 2 },
      { exId: 'l42', name: 'Stiff Legged Deadlift', muscle: 'Legs', sets: 2 },
      { exId: 'l10', name: 'Calf Raise',            muscle: 'Legs', sets: 2 },
      { exId: 'l7',  name: 'Hip Thrust',            muscle: 'Legs', sets: 1 },
      { exId: 'l37', name: 'Hip Adductor',          muscle: 'Legs', sets: 2 },
    ],
  },
];
