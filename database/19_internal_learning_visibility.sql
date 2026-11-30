-- Academy learning is internal. Publication alone does not grant anonymous access.
BEGIN;
DROP POLICY IF EXISTS "academy users view published modules" ON public.modules;
CREATE POLICY "academy users view published modules" ON public.modules FOR SELECT USING (
 public.current_profile_role() IN ('Instructor','Administrator') OR (
  public.current_profile_role()='Student' AND is_published AND EXISTS (
   SELECT 1 FROM public.enrolments e WHERE e.user_id=public.current_profile_id() AND e.cohort_id=modules.cohort_id
   AND e.status IN ('enrolled','active','completed') AND (modules.track IS NULL OR lower(modules.track)='all' OR lower(modules.track)=lower(e.track))
  )
 )
);
-- Lessons inherit their parent module's visibility. A bare EXISTS check would
-- expose every lesson to every caller (including anon) whenever any module
-- exists, so mirror the module access rules exactly.
DROP POLICY IF EXISTS "academy users view lessons for visible modules" ON public.lessons;
CREATE POLICY "academy users view lessons for visible modules" ON public.lessons FOR SELECT USING (
 public.current_profile_role() IN ('Instructor','Administrator') OR (
  public.current_profile_role()='Student' AND EXISTS (
   SELECT 1 FROM public.modules m
   WHERE m.id=lessons.module_id
     AND m.is_published
     AND EXISTS (
       SELECT 1 FROM public.enrolments e
       WHERE e.user_id=public.current_profile_id()
         AND e.cohort_id=m.cohort_id
         AND e.status IN ('enrolled','active','completed')
         AND (m.track IS NULL OR lower(m.track)='all' OR lower(m.track)=lower(e.track))
     )
  )
 )
);
DROP POLICY IF EXISTS "students view published assessments" ON public.assessments;
CREATE POLICY "students view published assessments" ON public.assessments FOR SELECT USING (
 public.current_profile_role()='Student' AND is_published AND EXISTS(SELECT 1 FROM public.modules m WHERE m.id=assessments.module_id)
);
DROP POLICY IF EXISTS "students view published assessment questions" ON public.assessment_questions;
CREATE POLICY "students view published assessment questions" ON public.assessment_questions FOR SELECT USING (
 public.current_profile_role()='Student' AND EXISTS(SELECT 1 FROM public.assessments a WHERE a.id=assessment_id AND a.is_published)
);
DROP POLICY IF EXISTS "internal announcement visibility" ON public.announcements;
CREATE POLICY "internal announcement visibility" ON public.announcements AS RESTRICTIVE FOR SELECT USING (public.current_profile_id() IS NOT NULL);
DROP POLICY IF EXISTS "internal class visibility" ON public.live_classes;
CREATE POLICY "internal class visibility" ON public.live_classes AS RESTRICTIVE FOR SELECT USING (public.current_profile_id() IS NOT NULL);
DROP POLICY IF EXISTS "academy users view approved partners" ON public.partners;
CREATE POLICY "academy users view approved partners" ON public.partners FOR SELECT USING (
 public.current_profile_id() IS NOT NULL AND status='approved'
);
REVOKE ALL ON FUNCTION public.clear_my_force_password_change() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.clear_my_force_password_change() TO authenticated;
COMMIT;
