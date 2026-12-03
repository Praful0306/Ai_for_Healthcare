"""Import every ORM model so Alembic metadata sees all tables across the platform."""

from app.db.b_models import (
    Appointment,
    AssistantSession,
    AssistantTurn,
    AvailabilityException,
    DoctorAvailability,
    JobRun,
    MessageDelivery,
    MessageJob,
    PushSubscription,
    TtsCache,
    VoiceBudget,
    VoiceCall,
    VoiceToolInvocation,
    VoiceWebhookEvent,
)
from app.db.base import Base
from app.modules.access.models import AccessCode, AccessExtensionRequest, AccessGrant
from app.modules.audit.models import AuditLog
from app.modules.auth.models import (
    AshaProfile,
    AshaVillage,
    AuthSession,
    CredentialSlip,
    DoctorProfile,
    User,
    UserPreference,
)
from app.modules.consultations.models import Consultation
from app.modules.encounters.models import Encounter, Observation, TriageAssessment
from app.modules.events.models import ChangeLog, DomainEvent
from app.modules.facilities.models import Facility, Village
from app.modules.notifications.models import Notification
from app.modules.patients.models import Patient
from app.modules.referrals.models import Referral, ReferralPacket
from app.modules.tasks.models import Task

__all__ = [
    "Base",
    "AccessCode",
    "AccessExtensionRequest",
    "AccessGrant",
    "Appointment",
    "AshaProfile",
    "AshaVillage",
    "AssistantSession",
    "AssistantTurn",
    "AuditLog",
    "AuthSession",
    "AvailabilityException",
    "ChangeLog",
    "Consultation",
    "CredentialSlip",
    "DoctorAvailability",
    "DoctorProfile",
    "DomainEvent",
    "Encounter",
    "Facility",
    "JobRun",
    "MessageDelivery",
    "MessageJob",
    "Notification",
    "Observation",
    "Patient",
    "PushSubscription",
    "Referral",
    "ReferralPacket",
    "Task",
    "TriageAssessment",
    "TtsCache",
    "User",
    "UserPreference",
    "Village",
    "VoiceBudget",
    "VoiceCall",
    "VoiceToolInvocation",
    "VoiceWebhookEvent",
]
