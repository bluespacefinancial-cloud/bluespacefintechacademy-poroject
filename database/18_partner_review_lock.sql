-- Suppliers edit drafts; submitted and published content is controlled by academy review.
BEGIN;
DROP POLICY IF EXISTS "partner course edit lifecycle" ON public.partner_courses;
CREATE POLICY "partner course edit lifecycle" ON public.partner_courses AS RESTRICTIVE FOR UPDATE
USING (public.current_profile_role()='Administrator' OR (partner_id=public.current_partner_id() AND status IN ('draft','changes_requested')))
WITH CHECK (public.current_profile_role()='Administrator' OR (partner_id=public.current_partner_id() AND status IN ('draft','changes_requested','submitted')));
DROP POLICY IF EXISTS "partner course delete lifecycle" ON public.partner_courses;
CREATE POLICY "partner course delete lifecycle" ON public.partner_courses AS RESTRICTIVE FOR DELETE
USING (public.current_profile_role()='Administrator' OR (partner_id=public.current_partner_id() AND status IN ('draft','changes_requested')));
DROP POLICY IF EXISTS "partner lesson insert lifecycle" ON public.partner_course_lessons;
CREATE POLICY "partner lesson insert lifecycle" ON public.partner_course_lessons AS RESTRICTIVE FOR INSERT
WITH CHECK (public.current_profile_role()='Administrator' OR EXISTS (SELECT 1 FROM public.partner_courses c WHERE c.id=course_id AND c.partner_id=public.current_partner_id() AND c.status IN ('draft','changes_requested')));
DROP POLICY IF EXISTS "partner lesson update lifecycle" ON public.partner_course_lessons;
CREATE POLICY "partner lesson update lifecycle" ON public.partner_course_lessons AS RESTRICTIVE FOR UPDATE
USING (public.current_profile_role()='Administrator' OR EXISTS (SELECT 1 FROM public.partner_courses c WHERE c.id=course_id AND c.partner_id=public.current_partner_id() AND c.status IN ('draft','changes_requested')))
WITH CHECK (public.current_profile_role()='Administrator' OR EXISTS (SELECT 1 FROM public.partner_courses c WHERE c.id=course_id AND c.partner_id=public.current_partner_id() AND c.status IN ('draft','changes_requested')));
DROP POLICY IF EXISTS "partner lesson delete lifecycle" ON public.partner_course_lessons;
CREATE POLICY "partner lesson delete lifecycle" ON public.partner_course_lessons AS RESTRICTIVE FOR DELETE
USING (public.current_profile_role()='Administrator' OR EXISTS (SELECT 1 FROM public.partner_courses c WHERE c.id=course_id AND c.partner_id=public.current_partner_id() AND c.status IN ('draft','changes_requested')));
COMMIT;
