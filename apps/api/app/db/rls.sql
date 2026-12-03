-- Sahayak AI Row-Level Security (RLS) schema, helper functions, policies, and role grants.
-- Executed by Alembic migration 0001_initial as sahayak_owner.

CREATE SCHEMA IF NOT EXISTS app;

CREATE OR REPLACE FUNCTION app.current_user_uuid() RETURNS uuid
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v text := NULLIF(current_setting('app.user_id', true), '');
BEGIN
    IF v IS NULL THEN
        RETURN NULL;
    END IF;
    RETURN v::uuid;
EXCEPTION WHEN invalid_text_representation THEN
    RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION app.current_voice_call_uuid() RETURNS uuid
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v text := NULLIF(current_setting('app.voice_call_id', true), '');
BEGIN
    IF v IS NULL THEN
        RETURN NULL;
    END IF;
    RETURN v::uuid;
EXCEPTION WHEN invalid_text_representation THEN
    RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION app.current_role() RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    SELECT COALESCE(NULLIF(current_setting('app.role', true), ''), 'anonymous');
$$;

CREATE OR REPLACE FUNCTION app.can_read_patient(p_patient_id uuid) RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
SET row_security = off
AS $$
DECLARE
    v_role text := app.current_role();
    v_uid  uuid := app.current_user_uuid();
    v_vcid uuid := app.current_voice_call_uuid();
BEGIN
    IF p_patient_id IS NULL THEN
        RETURN FALSE;
    END IF;
    IF v_role = 'system' THEN
        RETURN TRUE;
    END IF;
    IF v_role = 'voice' THEN
        IF v_vcid IS NULL THEN
            RETURN FALSE;
        END IF;
        RETURN EXISTS (
            SELECT 1 FROM public.voice_calls vc
            WHERE vc.id = v_vcid AND vc.patient_id = p_patient_id
        );
    END IF;
    IF v_uid IS NULL THEN
        RETURN FALSE;
    END IF;
    IF v_role = 'citizen' THEN
        RETURN EXISTS (
            SELECT 1
            FROM public.patients p
            LEFT JOIN public.patients g ON g.id = p.guardian_patient_id
            WHERE p.id = p_patient_id
              AND (p.owner_user_id = v_uid OR g.owner_user_id = v_uid)
        );
    END IF;
    IF v_role = 'asha' THEN
        RETURN EXISTS (
            SELECT 1
            FROM public.patients p
            WHERE p.id = p_patient_id
              AND (
                  p.assigned_asha_user_id = v_uid
                  OR p.registered_by = v_uid
                  OR EXISTS (
                      SELECT 1 FROM public.asha_villages av
                      WHERE av.asha_user_id = v_uid AND av.village_id = p.village_id
                  )
              )
        );
    END IF;
    IF v_role = 'doctor' THEN
        RETURN EXISTS (
            SELECT 1
            FROM public.access_grants ag
            WHERE ag.patient_id = p_patient_id
              AND ag.doctor_user_id = v_uid
              AND ag.revoked_at IS NULL
              AND now() BETWEEN ag.starts_at AND ag.expires_at
        );
    END IF;
    RETURN FALSE;
END;
$$;

CREATE OR REPLACE FUNCTION app.can_insert_patient(
    p_owner_user_id uuid,
    p_guardian_patient_id uuid,
    p_village_id uuid,
    p_assigned_asha_user_id uuid,
    p_registered_by uuid
) RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
SET row_security = off
AS $$
DECLARE
    v_role text := app.current_role();
    v_uid  uuid := app.current_user_uuid();
BEGIN
    IF v_role = 'system' THEN
        RETURN TRUE;
    END IF;
    IF v_uid IS NULL THEN
        RETURN FALSE;
    END IF;
    IF v_role = 'citizen' THEN
        RETURN p_owner_user_id = v_uid
            OR (
                p_guardian_patient_id IS NOT NULL AND EXISTS (
                    SELECT 1 FROM public.patients g
                    WHERE g.id = p_guardian_patient_id AND g.owner_user_id = v_uid
                )
            );
    END IF;
    IF v_role = 'asha' THEN
        RETURN p_registered_by = v_uid
            OR p_assigned_asha_user_id = v_uid
            OR EXISTS (
                SELECT 1 FROM public.asha_villages av
                WHERE av.asha_user_id = v_uid AND av.village_id = p_village_id
            );
    END IF;
    RETURN FALSE;
END;
$$;

CREATE OR REPLACE FUNCTION app.can_read_referral(p_referral_id uuid) RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
SET row_security = off
AS $$
DECLARE
    v_role text := app.current_role();
    v_uid  uuid := app.current_user_uuid();
BEGIN
    IF p_referral_id IS NULL THEN
        RETURN FALSE;
    END IF;
    IF v_role = 'system' THEN
        RETURN TRUE;
    END IF;
    IF v_uid IS NULL THEN
        RETURN FALSE;
    END IF;
    IF v_role = 'asha' THEN
        RETURN EXISTS (
            SELECT 1 FROM public.referrals r
            WHERE r.id = p_referral_id AND r.from_user_id = v_uid
        );
    END IF;
    IF v_role = 'doctor' THEN
        RETURN EXISTS (
            SELECT 1
            FROM public.referrals r
            JOIN public.doctor_profiles dp ON dp.user_id = v_uid
            WHERE r.id = p_referral_id
              AND dp.verification_status = 'APPROVED'
              AND (
                  r.to_doctor_id = v_uid
                  OR (r.to_doctor_id IS NULL AND r.to_facility_id = dp.facility_id)
              )
              AND (r.closed_at IS NULL OR r.closed_at > now() - interval '30 days')
        );
    END IF;
    RETURN FALSE;
END;
$$;

-- Enable & FORCE RLS on all 13 patient-scoped tables
ALTER TABLE public.patients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.patients FORCE ROW LEVEL SECURITY;
CREATE POLICY patients_select_policy ON public.patients FOR SELECT USING (app.can_read_patient(id));
CREATE POLICY patients_insert_policy ON public.patients FOR INSERT WITH CHECK (
    app.can_insert_patient(owner_user_id, guardian_patient_id, village_id, assigned_asha_user_id, registered_by)
);
CREATE POLICY patients_update_policy ON public.patients FOR UPDATE
    USING (app.can_read_patient(id)) WITH CHECK (app.can_read_patient(id));
CREATE POLICY patients_delete_policy ON public.patients FOR DELETE USING (app.can_read_patient(id));

ALTER TABLE public.encounters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.encounters FORCE ROW LEVEL SECURITY;
CREATE POLICY encounters_rls ON public.encounters FOR ALL
    USING (app.can_read_patient(patient_id)) WITH CHECK (app.can_read_patient(patient_id));

ALTER TABLE public.observations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.observations FORCE ROW LEVEL SECURITY;
CREATE POLICY observations_rls ON public.observations FOR ALL
    USING (app.can_read_patient(patient_id)) WITH CHECK (app.can_read_patient(patient_id));

ALTER TABLE public.triage_assessments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.triage_assessments FORCE ROW LEVEL SECURITY;
CREATE POLICY triage_assessments_rls ON public.triage_assessments FOR ALL
    USING (app.can_read_patient(patient_id)) WITH CHECK (app.can_read_patient(patient_id));

ALTER TABLE public.referrals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.referrals FORCE ROW LEVEL SECURITY;
CREATE POLICY referrals_rls ON public.referrals FOR ALL
    USING (app.can_read_patient(patient_id) OR app.can_read_referral(id))
    WITH CHECK (app.can_read_patient(patient_id) OR app.can_read_referral(id));

ALTER TABLE public.referral_packets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.referral_packets FORCE ROW LEVEL SECURITY;
CREATE POLICY referral_packets_rls ON public.referral_packets FOR ALL
    USING (app.can_read_patient(patient_id) OR app.can_read_referral(referral_id))
    WITH CHECK (app.can_read_patient(patient_id) OR app.can_read_referral(referral_id));

ALTER TABLE public.consultations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.consultations FORCE ROW LEVEL SECURITY;
CREATE POLICY consultations_rls ON public.consultations FOR ALL
    USING (
        app.can_read_patient(patient_id)
        OR (app.current_role() = 'doctor' AND doctor_user_id = app.current_user_uuid())
    )
    WITH CHECK (app.can_read_patient(patient_id));

ALTER TABLE public.access_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.access_codes FORCE ROW LEVEL SECURITY;
CREATE POLICY access_codes_rls ON public.access_codes FOR ALL
    USING (app.can_read_patient(patient_id)) WITH CHECK (app.can_read_patient(patient_id));

ALTER TABLE public.access_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.access_grants FORCE ROW LEVEL SECURITY;
CREATE POLICY access_grants_rls ON public.access_grants FOR ALL
    USING (
        app.can_read_patient(patient_id)
        OR (app.current_role() = 'doctor' AND doctor_user_id = app.current_user_uuid())
    )
    WITH CHECK (app.can_read_patient(patient_id) OR app.current_role() = 'system');

ALTER TABLE public.appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appointments FORCE ROW LEVEL SECURITY;
CREATE POLICY appointments_rls ON public.appointments FOR ALL
    USING (
        app.can_read_patient(patient_id)
        OR (app.current_role() = 'doctor' AND doctor_user_id = app.current_user_uuid())
    )
    WITH CHECK (app.can_read_patient(patient_id) OR app.current_role() = 'system');

ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tasks FORCE ROW LEVEL SECURITY;
CREATE POLICY tasks_rls ON public.tasks FOR ALL
    USING (
        (patient_id IS NOT NULL AND app.can_read_patient(patient_id))
        OR app.current_role() = 'system'
        OR (app.current_role() = 'asha' AND assignee_user_id = app.current_user_uuid())
    )
    WITH CHECK (
        (patient_id IS NOT NULL AND app.can_read_patient(patient_id))
        OR app.current_role() = 'system'
        OR (app.current_role() = 'asha' AND assignee_user_id = app.current_user_uuid())
    );

ALTER TABLE public.voice_calls ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.voice_calls FORCE ROW LEVEL SECURITY;
CREATE POLICY voice_calls_rls ON public.voice_calls FOR ALL
    USING (
        app.current_role() = 'system'
        OR (app.current_role() = 'voice' AND id = app.current_voice_call_uuid())
        OR (patient_id IS NOT NULL AND app.can_read_patient(patient_id))
    )
    WITH CHECK (app.current_role() = 'system' OR (app.current_role() = 'voice' AND id = app.current_voice_call_uuid()));

ALTER TABLE public.assistant_turns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assistant_turns FORCE ROW LEVEL SECURITY;
CREATE POLICY assistant_turns_rls ON public.assistant_turns FOR ALL
    USING (
        app.current_role() = 'system'
        OR user_id = app.current_user_uuid()
        OR (patient_id IS NOT NULL AND app.can_read_patient(patient_id))
    )
    WITH CHECK (
        app.current_role() = 'system'
        OR user_id = app.current_user_uuid()
    );

-- Grants to runtime role sahayak_app
GRANT USAGE ON SCHEMA app TO sahayak_app;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA app TO sahayak_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO sahayak_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO sahayak_app;
