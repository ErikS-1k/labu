import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { getAuthUser } from '@/lib/auth'
import PostCard, { POST_CARD_SELECT, type PostCardData } from '@/components/posts/PostCard'
import { ColumnaVacia, PublicarCTA } from '@/components/panel/PublicarCTA'
import EmptyFeedState from '@/components/posts/EmptyFeedState'
import OnboardingBanner from '@/components/onboarding/OnboardingBanner'
import PageHeader from '@/components/ui/PageHeader'
import InfinitePostFeed from '@/components/panel/InfinitePostFeed'
import UnreadMessagesBanner from '@/components/mensajes/UnreadMessagesBanner'

export const metadata = { title: 'Inicio — Labu' }

const baseSelect = POST_CARD_SELECT

const INMEDIATOS_LIMIT = 10
const FEED_PAGE_SIZE   = 20

export default async function PanelPage() {
  const supabase = await createClient()
  const user     = await getAuthUser()

  // Datos del usuario para el banner de onboarding
  let step1Done = false
  let step2Done = false
  let step3Done = true
  let step4Done = false
  if (user) {
    const [{ data: perfil }, { count: postsCount }] = await Promise.all([
      // first_login y onboarding_notifications_done no tienen permiso de lectura directa
      // (solo las columnas públicas): se leen con mi_perfil(), que devuelve la fila propia
      supabase
        .rpc('mi_perfil')
        .select('avatar_url, bio, location, first_login, onboarding_notifications_done')
        .single(),
      supabase
        .from('posts')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', user.id),
    ])
    step1Done = !!(perfil?.avatar_url && perfil?.bio && perfil?.location)
    step2Done = (postsCount ?? 0) > 0
    step3Done = !(perfil?.first_login ?? true)
    step4Done = !!(perfil?.onboarding_notifications_done)
  }
  const allDone = step1Done && step2Done && step3Done && step4Done

  // Sección "Disponibles ahora"
  const { data: inmediatosRaw } = await supabase
    .from('posts')
    .select(baseSelect)
    .eq('is_active', true)
    .contains('modality', ['inmediato'])
    .order('created_at', { ascending: false })
    .limit(INMEDIATOS_LIMIT)
  const inmediatos    = (inmediatosRaw ?? []) as unknown as PostCardData[]
  const inmediatosIds = inmediatos.map(p => p.id)
  const inmediatosSet = new Set(inmediatosIds)

  // Feed principal — primer batch (más de lo necesario para compensar solapamiento con inmediatos)
  const { data: feedRaw } = await supabase
    .from('posts')
    .select(baseSelect)
    .eq('is_active', true)
    .order('created_at', { ascending: false })
    .limit(FEED_PAGE_SIZE + inmediatos.length)
  const feed = ((feedRaw ?? []) as unknown as PostCardData[])
    .filter(p => !inmediatosSet.has(p.id))
    .slice(0, FEED_PAGE_SIZE)

  // Desktop (lg+): dos columnas, una por tipo, cada una con su propio scroll infinito.
  // Incluyen los inmediatos (en mobile van aparte, en "Disponibles ahora").
  const columna = (tipo: 'oferta' | 'requerimiento') => supabase
    .from('posts')
    .select(baseSelect)
    .eq('is_active', true)
    .eq('type', tipo)
    .order('created_at', { ascending: false })
    .limit(FEED_PAGE_SIZE)
  const [{ data: ofertasRaw }, { data: busquedasRaw }] = await Promise.all([columna('oferta'), columna('requerimiento')])
  const ofertas  = (ofertasRaw ?? []) as unknown as PostCardData[]
  const busquedas = (busquedasRaw ?? []) as unknown as PostCardData[]

  return (
    <div className="mx-auto max-w-2xl px-4 py-6 lg:max-w-5xl">
      <PageHeader title="Inicio" subtitle="Descubrí quién puede ayudarte" />

      {/* Mensajes sin leer — arriba de todo: es lo más urgente para el usuario */}
      {user && <UnreadMessagesBanner />}

      {user && !allDone && (
        <OnboardingBanner step1Done={step1Done} step2Done={step2Done} step3Done={step3Done} step4Done={step4Done} />
      )}

      {/* Banner para visitantes */}
      {!user && (
        <div className="mb-6 rounded-xl border border-surface-2 bg-surface-1 px-5 py-4">
          <p className="text-sm font-semibold text-white">Estás explorando Labu como visitante</p>
          <p className="mt-1 text-sm text-zinc-400">
            Creá una cuenta gratis para publicar tu servicio, buscar trabajo y contactar a otros usuarios.
          </p>
          <div className="mt-3 flex gap-2">
            <Link
              href="/registro"
              className="rounded-lg bg-blue-500 px-3 py-1.5 text-sm font-medium text-white transition-colors hover:bg-blue-600"
            >
              Crear cuenta
            </Link>
            <Link
              href="/login"
              className="rounded-lg border border-surface-2 px-3 py-1.5 text-sm text-zinc-300 transition-colors hover:bg-surface-2"
            >
              Iniciar sesión
            </Link>
          </div>
        </div>
      )}

      {/* ── Mobile (< lg): lista única, como siempre ── */}
      <div className="lg:hidden">
        {/* Acciones de publicación */}
        <div className="mb-8 grid grid-cols-2 gap-3">
          <PublicarCTA tipo="oferta" isLoggedIn={!!user} />
          <PublicarCTA tipo="requerimiento" isLoggedIn={!!user} />
        </div>

        {/* Sección inmediatos */}
        {inmediatos.length > 0 && (
          <section className="mt-6 mb-2">
            <div className="mb-3 flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-green-400" />
              <p className="text-sm font-semibold text-zinc-300">Disponibles ahora</p>
            </div>
            <div className="flex flex-col gap-4">
              {inmediatos.map(p => <PostCard key={p.id} post={p} from="panel" />)}
            </div>
          </section>
        )}

        {/* Divider y label solo si hay feed */}
        {feed.length > 0 && (
          <p className="mt-6 mb-3 text-xs font-semibold uppercase tracking-wide text-zinc-500">
            Todos los posts
          </p>
        )}

        {/* Feed con infinite scroll */}
        {feed.length > 0 ? (
          <InfinitePostFeed initialPosts={feed} inmediatosIds={inmediatosIds} />
        ) : (
          !inmediatos.length && (
            <EmptyFeedState
              isLoggedIn={!!user}
              hayFiltros={false}
            />
          )
        )}
      </div>

      {/* ── Desktop (lg+): Servicios | Búsquedas. Sin scroll propio: baja toda la página a la par ── */}
      <div className="hidden items-start gap-6 lg:grid lg:grid-cols-2">
        {([['oferta', ofertas], ['requerimiento', busquedas]] as const).map(([tipo, lista]) => (
          <section key={tipo} className="flex min-w-0 flex-col gap-4" aria-label={tipo === 'oferta' ? 'Servicios ofrecidos' : 'Búsquedas de trabajo'}>
            <PublicarCTA tipo={tipo} isLoggedIn={!!user} />
            {lista.length > 0
              ? <InfinitePostFeed initialPosts={lista} inmediatosIds={[]} tipo={tipo} />
              : <ColumnaVacia tipo={tipo} isLoggedIn={!!user} />}
          </section>
        ))}
      </div>
    </div>
  )
}
