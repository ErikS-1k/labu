-- =====================================================
-- Fix de seguridad: cerrar lectura pública de columnas
-- sensibles en public.users
-- =====================================================

-- 1. Función mi_perfil(): permite al usuario leer todas
--    sus propias columnas, incluyendo sensibles.
create or replace function public.mi_perfil()
returns setof public.users
language sql
security definer
set search_path = public
stable
as $$
  select * from public.users where id = auth.uid();
$$;

revoke execute on function public.mi_perfil() from public, anon;
grant execute on function public.mi_perfil() to authenticated;

-- 2. Hacer buscar_usuarios SECURITY DEFINER
--    (va a seguir leyendo columnas internas de users
--     cuando el rol authenticated ya no tenga permiso).
--    Firma verificada en supabase/search_functions.sql: (p_terminos text[], p_limite int).
--    Ya tiene search_path fijo (set search_path = public).
alter function public.buscar_usuarios(text[], integer) security definer;

-- 3. Asegurar que el trigger update_user_rating sea DEFINER
--    (hoy es invoker y probablemente ya está roto en prod,
--     pero no se nota porque hay 0 opiniones).
alter function public.update_user_rating() security definer;
--    Una función SECURITY DEFINER sin search_path fijo se puede engañar creando tablas
--    con el mismo nombre en otro schema. Se fija igual que en las demás funciones.
alter function public.update_user_rating() set search_path = public;

-- 4. Revocar SELECT amplio sobre users
revoke select on public.users from anon;
revoke select on public.users from authenticated;

-- 5. Grant selectivo de columnas públicas
grant select (
  id,
  username,
  first_name,
  headline,
  avatar_url,
  bio,
  location,
  rating_avg,
  rating_count,
  created_at
) on public.users to anon, authenticated;
