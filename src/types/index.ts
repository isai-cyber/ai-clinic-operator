export interface Patient {
  id: string;
  full_name: string;
  date_of_birth: string;
  gender?: string;
  blood_type?: string;
  email?: string;
  phone?: string;
  address?: string;
  photo_url?: string;
  emergency_contact_name?: string;
  emergency_contact_phone?: string;
  allergies: string[];
  chronic_conditions: string[];
  current_medications: Medication[];
  status: 'activo' | 'seguimiento' | 'emergencia' | 'revision';
  created_at: string;
}

export interface Medication {
  name: string;
  dosage: string;
  frequency: string;
}

export interface Appointment {
  id: string;
  patient_id: string;
  doctor_id: string;
  appointment_date: string;
  duration_minutes: number;
  type: 'presencial' | 'teleconsulta';
  status: 'programada' | 'confirmada' | 'completada' | 'cancelada';
  reason?: string;
  notes?: string;
  created_at: string;
  patient?: Patient;
}

export interface MedicalRecord {
  id: string;
  patient_id: string;
  doctor_id: string;
  appointment_id?: string;
  consultation_date: string;
  reason_for_visit?: string;
  vital_signs: VitalSigns;
  examination_notes?: string;
  diagnosis?: string;
  treatment?: string;
  prescriptions: any[];
  attachments: string[];
  created_at: string;
}

export interface VitalSigns {
  blood_pressure?: string;
  temperature?: number;
  weight?: number;
  height?: number;
  heart_rate?: number;
}

export interface Message {
  id: string;
  sender_id: string;
  sender_type: 'doctor' | 'patient';
  recipient_id: string;
  recipient_type: 'doctor' | 'patient';
  subject?: string;
  content: string;
  is_read: boolean;
  attachments: string[];
  created_at: string;
}

export interface MedicalAlert {
  id: string;
  patient_id: string;
  alert_type: 'medicación' | 'control' | 'estudio' | 'vacuna';
  title: string;
  description?: string;
  priority: 'baja' | 'media' | 'alta' | 'urgente';
  due_date?: string;
  status: 'pendiente' | 'completada' | 'vencida';
  created_at: string;
}
