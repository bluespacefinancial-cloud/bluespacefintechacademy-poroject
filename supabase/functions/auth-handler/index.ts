import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS, PUT, DELETE"
};
function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json"
    }
  });
}
serve(async (req)=>{
  if (req.method === "OPTIONS") {
    return new Response("ok", {
      headers: corsHeaders
    });
  }
  try {
    const admin = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "");
    const publicAuth = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_ANON_KEY") ?? "", { auth: { persistSession: false, autoRefreshToken: false } });
    const url = new URL(req.url);
    const path = url.pathname
      .replace(/^\/functions\/v1\/auth-handler/, "")
      .replace(/^\/auth-handler/, "")
      .replace(/\/$/, "");

    let body: any = {};
    if (req.method === "POST") {
      try {
        body = await req.json();
      } catch {
        body = {};
      }
    }

    // Login and applications do not require an existing session.
    if (req.method === "POST" && (path === "/login" || body?.action === "login")) {
      const { email, password } = body;
      if (!email || !password) return json({
        error: "Missing credentials"
      }, 400);
      const { data, error } = await publicAuth.auth.signInWithPassword({
        email,
        password
      });
      if (error) return json({
        error: error.message
      }, 401);
      return json(data);
    }
    if (req.method === "POST" && (path === "/apply" || body?.action === "apply")) {
      const { email, password, name, phone, role, track, organisation, motivation, website, teachingDomains, teachingExperience, partnershipFocus, partnershipDetails } = body;
      if (!email || !password || !name || ![
        "Student",
        "Instructor",
        "Partner"
      ].includes(role)) {
        return json({
          error: "name, email, password and a valid role are required"
        }, 400);
      }
      if (typeof email !== "string" || typeof name !== "string" || typeof password !== "string" || password.length < 8 || new TextEncoder().encode(password).length > 72) {
        return json({
          error: "Enter a valid email and name, and use a password of at least 8 characters and no more than 72 bytes"
        }, 400);
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) || email.trim().length > 191 || name.trim().length > 191) {
        return json({
          error: "Enter a valid email address and a name under 192 characters"
        }, 400);
      }
      if (phone && String(phone).length > 191 || organisation && String(organisation).length > 200 || motivation && String(motivation).length > 2000 || website && String(website).length > 500 || teachingExperience && String(teachingExperience).length > 3000 || partnershipDetails && String(partnershipDetails).length > 3000) {
        return json({
          error: "One or more application fields are too long"
        }, 400);
      }
      if (role === "Student" && ![
        "Finsoft",
        "Finops"
      ].includes(track)) {
        return json({
          error: "Students must choose a valid track"
        }, 400);
      }
      const validTeachingDomains = [
        "FaaS",
        "FinCore",
        "FinOps",
        "FinInfra"
      ];
      if (role === "Instructor" && (!Array.isArray(teachingDomains) || teachingDomains.length === 0 || teachingDomains.some((domain)=>!validTeachingDomains.includes(domain)) || typeof teachingExperience !== "string" || !teachingExperience.trim())) {
        return json({
          error: "Choose teaching domains and describe your relevant experience"
        }, 400);
      }
      const validPartnershipFocus = [
        "Learning content",
        "Project briefs",
        "Mentorship",
        "Internships and hiring",
        "Other"
      ];
      if (role === "Partner" && (typeof organisation !== "string" || !organisation.trim() || !validPartnershipFocus.includes(partnershipFocus) || typeof partnershipDetails !== "string" || !partnershipDetails.trim())) {
        return json({
          error: "Partner applications require an organisation, partnership focus, and details"
        }, 400);
      }
      if (website) {
        try {
          const websiteUrl = new URL(website);
          if (![
            "http:",
            "https:"
          ].includes(websiteUrl.protocol)) throw new Error("Unsupported website protocol");
        } catch  {
          return json({
            error: "Enter a valid website URL"
          }, 400);
        }
      }
      const normalizedEmail = email.trim().toLowerCase();
      let appOrigin = Deno.env.get("APP_ORIGIN") || "";
      if (appOrigin && !appOrigin.startsWith("http://") && !appOrigin.startsWith("https://")) {
        appOrigin = `https://${appOrigin}`;
      }
      let emailRedirectTo: string | undefined = undefined;
      try {
        if (appOrigin) {
          emailRedirectTo = new URL("/student-login?emailVerified=1", appOrigin).toString();
        }
      } catch {
        emailRedirectTo = undefined;
      }
      const { data, error } = await publicAuth.auth.signUp({
        email: normalizedEmail,
        password,
        options: {
          data: {
            type: role,
            name: name.trim()
          },
          ...emailRedirectTo ? {
            emailRedirectTo
          } : {}
        }
      });
      if (error) return json({
        error: error.message
      }, 400);
      if (!data.user) return json({
        error: "Unable to create account"
      }, 500);
      // Duplicate signups may return an obfuscated user. Never link or overwrite
      // an existing academy profile on the strength of a public email input.
      if (!data.user.identities?.length) return json({ error: "An account may already exist. Sign in or contact the academy team." }, 409);
      const { error: applicationError } = await admin.rpc("submit_academy_application", {
        p_profile: { auth_user_id: data.user.id, name: name.trim(), email: normalizedEmail, type: role, phone: phone || null },
        p_application: {
          track: role === "Student" ? track : null,
          organisation: role === "Partner" ? organisation.trim() : null,
          motivation: motivation || null,
          website: role === "Partner" ? website?.trim() || null : null,
          teaching_domains: role === "Instructor" ? teachingDomains : [],
          teaching_experience: role === "Instructor" ? teachingExperience.trim() : null,
          partnership_focus: role === "Partner" ? partnershipFocus : null,
          partnership_details: role === "Partner" ? partnershipDetails.trim() : null
        }
      });
      if (applicationError) {
        console.error("Application persistence failed:", applicationError.code);
        return json({ error: applicationError.code === "23505" ? "An account may already exist. Sign in or contact the academy team." : "Unable to submit your application. Please try again or contact the academy team." }, applicationError.code === "23505" ? 409 : 503);
      }

      // Notify administrator(s) when an application is submitted
      const resendKey = Deno.env.get("RESEND_API_KEY");
      const fromEmail = Deno.env.get("EMAIL_FROM");
      if (resendKey && fromEmail) {
        try {
          const { data: adminUsers } = await admin
            .from("users")
            .select("email")
            .eq("type", "Administrator")
            .eq("is_active", 1);

          const adminEmails = new Set<string>();
          if (adminUsers?.length) {
            for (const row of adminUsers) {
              if (row.email) adminEmails.add(row.email.trim().toLowerCase());
            }
          }
          const envAdmin = Deno.env.get("ADMIN_NOTIFY_EMAIL");
          if (envAdmin) adminEmails.add(envAdmin.trim().toLowerCase());
          if (adminEmails.size === 0) adminEmails.add("academy.lead@bluespacefintechacademy.com");

          const appBase = appOrigin || "https://bluespacefintechacademy.vercel.app";
          const adminQueueUrl = `${appBase}/applications`;
          const safeName = String(name || "").replace(/[&<>"']/g, "");
          const safeEmail = String(normalizedEmail || "").replace(/[&<>"']/g, "");
          const safeRole = String(role || "").replace(/[&<>"']/g, "");
          const safeTrack = track ? String(track).replace(/[&<>"']/g, "") : "";
          const safePhone = phone ? String(phone).replace(/[&<>"']/g, "") : "";
          const safeMotivation = motivation ? String(motivation).replace(/[&<>"']/g, "") : "";
          const safeOrg = organisation ? String(organisation).replace(/[&<>"']/g, "") : "";

          const adminEmailHtml = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>New Academy Application</title></head>
<body style="margin:0;background:#f5f7fb;color:#172033;font-family:Arial,Helvetica,sans-serif">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#f5f7fb;padding:28px 12px">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;background:#ffffff;border:1px solid #e5e7eb;border-radius:8px;overflow:hidden">
          <tr>
            <td style="padding:26px 32px 20px;border-bottom:1px solid #e5e7eb;background:#ffffff">
              <img src="https://bluespacefintechacademy.vercel.app/logo-dark.png" width="220" alt="BlueSPACE Financial Cloud" style="display:block;width:220px;max-width:100%;height:auto;border:0;outline:none;text-decoration:none">
            </td>
          </tr>
          <tr>
            <td style="padding:30px 32px 34px">
              <span style="display:inline-block;padding:4px 10px;background:#0000ff;color:#ffffff;font-size:11px;font-weight:bold;text-transform:uppercase;border-radius:3px;letter-spacing:0.5px">Admissions Alert</span>
              <h1 style="margin:14px 0 8px;color:#172033;font-size:22px;line-height:1.3">New ${safeRole} Application Received</h1>
              <p style="margin:0 0 20px;color:#64748b;font-size:14px">A new candidate application was just submitted and is awaiting your admissions decision.</p>
              
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border:1px solid #e2e8f0;border-radius:6px;background:#f8fafc;margin-bottom:24px">
                <tr><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-weight:bold;font-size:13px;width:140px;color:#475569">Candidate Name</td><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-size:14px;color:#0f172a"><strong>${safeName}</strong></td></tr>
                <tr><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-weight:bold;font-size:13px;color:#475569">Email Address</td><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-size:14px;color:#0f172a"><a href="mailto:${safeEmail}" style="color:#0000ff;text-decoration:none">${safeEmail}</a></td></tr>
                ${safePhone ? `<tr><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-weight:bold;font-size:13px;color:#475569">Phone</td><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-size:14px;color:#0f172a">${safePhone}</td></tr>` : ''}
                <tr><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-weight:bold;font-size:13px;color:#475569">Requested Role</td><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-size:14px;color:#0f172a"><strong>${safeRole}</strong></td></tr>
                ${safeTrack ? `<tr><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-weight:bold;font-size:13px;color:#475569">Fellowship Track</td><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-size:14px;color:#0000ff;font-weight:bold">${safeTrack}</td></tr>` : ''}
                ${safeMotivation ? `<tr><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-weight:bold;font-size:13px;color:#475569">Goals / Motivation</td><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-size:13px;color:#334155;line-height:1.5">${safeMotivation}</td></tr>` : ''}
                ${safeOrg ? `<tr><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-weight:bold;font-size:13px;color:#475569">Organisation</td><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-size:14px;color:#0f172a"><strong>${safeOrg}</strong></td></tr>` : ''}
              </table>

              <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:24px 0 10px">
                <tr>
                  <td bgcolor="#0000ff" style="border-radius:5px">
                    <a href="${adminQueueUrl}" style="display:inline-block;padding:13px 22px;color:#ffffff;font-family:Arial,sans-serif;font-size:14px;font-weight:bold;text-decoration:none">Review in Admissions Queue &rarr;</a>
                  </td>
                </tr>
              </table>
              <p style="margin:16px 0 0;font-size:12px;color:#64748b">Log into the administrator dashboard to assign a cohort, review track details, and approve or reject this candidate.</p>
            </td>
          </tr>
          <tr>
            <td style="padding:18px 32px;background:#f8fafc;border-top:1px solid #e5e7eb;color:#64748b;font-size:12px;line-height:1.6">
              BlueSPACE Fintech Academy &middot; Admissions Operations<br>
              <a href="${appBase}" style="color:#0000ff;text-decoration:none">Visit Academy Administration</a>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

          await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${resendKey}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              from: fromEmail,
              to: Array.from(adminEmails),
              subject: `[Admissions Alert] New ${safeRole} Application: ${safeName}`,
              html: adminEmailHtml,
              text: `New ${safeRole} application received from ${safeName} (${safeEmail}). Review in queue: ${adminQueueUrl}`,
            }),
          });
        } catch (emailErr) {
          console.error("Failed to notify administrator of application:", emailErr);
        }
      }

      return json({
        submitted: true,
        emailConfirmationRequired: !data.user.email_confirmed_at
      }, 201);
    }
    // Everything below requires a valid session.
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({
      error: "Unauthorized"
    }, 401);
    const token = authHeader.replace("Bearer ", "");
    const { data: authData, error: authError } = await admin.auth.getUser(token);
    if (authError || !authData?.user) return json({
      error: "Unauthorized"
    }, 401);
    // public.users.id is a bigint profile id, not the Supabase auth UUID.
    // Bridge by email, matching public.current_profile_id().
    const { data: profile, error: profileError } = await admin.from("users").select("id, type, is_active").eq("auth_user_id", authData.user.id).maybeSingle();
    if (profileError) return json({
      error: profileError.message
    }, 500);
    // Get profile
    if (req.method === "GET" && path === "/profile") {
      if (!profile) return json({
        error: "No academy profile for this account"
      }, 404);
      if (profile.is_active !== 1) return json({
        error: "Account deactivated"
      }, 403);
      return json(profile);
    }
    // Provision a new user. Administrator only.
    if (req.method === "POST" && (path === "/signup" || body?.action === "signup")) {
      if (profile?.type !== "Administrator" || profile?.is_active !== 1) {
        return json({
          error: "Administrator only"
        }, 403);
      }
      const { email, password, type, name } = body;
      if (!email || !password || ![
        "Student",
        "Instructor",
        "Partner",
        "Administrator"
      ].includes(type)) {
        return json({
          error: "email, password and a valid type are required"
        }, 400);
      }
      const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { type, name } });
      if (error) return json({
        error: error.message
      }, 400);
      // There is no auth.users -> public.users trigger, so create the profile
      // row the role checks depend on.
      const { error: profileInsertError } = await admin.from("users").insert({
        auth_user_id: data.user.id,
        force_password_change: 1,
        name: name || email,
        email,
        type,
        is_active: 1
      });
      if (profileInsertError) return json({
        error: profileInsertError.message
      }, 500);
      return json(data, 201);
    }
    return json({
      error: "Not found"
    }, 404);
  } catch (error) {
    return json({
      error: error instanceof Error ? error.message : String(error)
    }, 500);
  }
});
