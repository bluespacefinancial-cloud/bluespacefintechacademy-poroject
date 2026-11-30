/* eslint-disable react-hooks/set-state-in-effect */
import { useEffect, useState } from 'react'
import { CheckCircle, Plus } from 'lucide-react'
import { Button } from '../components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card'
import { Input } from '../components/ui/input'
import { Badge } from '../components/ui/badge'
import { api } from '../lib/backend'
import StorageImage from '../components/StorageImage'

export default function PartnerManagement() {
  const [partners, setPartners] = useState([])
  const [partnerUsers, setPartnerUsers] = useState([])
  const [form, setForm] = useState({ name: '', slug: '', description: '', logo_url: '', website: '' })
  const [error, setError] = useState('')
  const load = async () => { const [{ data, error: loadError }, { data: users, error: usersError }] = await Promise.all([api.from('partners').select('*').order('created_at', { ascending: false }), api.from('users').select('id, name, email, partner_id').eq('type', 'Partner').order('name')]); if (loadError || usersError) throw loadError || usersError; setPartners(data || []); setPartnerUsers(users || []) }
  useEffect(() => { load().catch((loadError) => setError(loadError.message || 'Unable to load partners')) }, [])
  const create = async (event) => { event.preventDefault(); const { error: createError } = await api.from('partners').insert(form); if (createError) { setError(createError.message); return } setForm({ name: '', slug: '', description: '', logo_url: '', website: '' }); await load() }
  const approve = async (partner) => { const { error: updateError } = await api.from('partners').update({ status: 'approved', approved_at: new Date().toISOString() }).eq('id', partner.id); if (updateError) setError(updateError.message); else await load() }
  const assignUser = async (userId, partnerId) => { const { error: assignError } = await api.rpc('assign_partner_user', { p_user_id: Number(userId), p_partner_id: partnerId ? Number(partnerId) : null }); if (assignError) setError(assignError.message); else await load() }
  return (
    <div className="w-full space-y-6">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Partner Agencies</h1>
        <p className="text-sm text-gray-500 dark:text-gray-400">Onboard agencies, connect partner accounts and approve course publishing access.</p>
      </div>
      {error && <p className="mb-4 rounded-md bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 p-3 text-sm text-red-700 dark:text-red-300">{error}</p>}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="dark:border-gray-800">
          <CardHeader>
            <CardTitle className="text-sm">Onboard partner</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={create} className="space-y-3">
              <Input placeholder="Agency name" required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
              <Input placeholder="Unique slug" required value={form.slug} onChange={(event) => setForm({ ...form, slug: event.target.value })} />
              <Input placeholder="Logo URL" value={form.logo_url} onChange={(event) => setForm({ ...form, logo_url: event.target.value })} />
              <Input placeholder="Website" value={form.website} onChange={(event) => setForm({ ...form, website: event.target.value })} />
              <textarea
                className="w-full rounded border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-800 text-gray-900 dark:text-white p-2 text-sm"
                placeholder="Description"
                value={form.description}
                onChange={(event) => setForm({ ...form, description: event.target.value })}
              />
              <Button type="submit"><Plus size={14} className="mr-2" />Create partner</Button>
            </form>
          </CardContent>
        </Card>
        <div className="space-y-3 lg:col-span-2">
          {partners.map((partner) => (
            <Card key={partner.id} className="dark:border-gray-800">
              <CardContent className="space-y-3 p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    {partner.logo_url && <StorageImage src={partner.logo_url} alt="" className="h-10 w-10 rounded object-contain" />}
                    <div>
                      <p className="text-sm font-medium text-gray-900 dark:text-white">{partner.name}</p>
                      <p className="text-xs text-gray-500 dark:text-gray-400">{partner.slug}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline">{partner.status}</Badge>
                    {partner.status === 'pending' && (
                      <Button size="sm" onClick={() => approve(partner)}>
                        <CheckCircle size={14} className="mr-1" />Approve
                      </Button>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {partnerUsers.filter((user) => user.partner_id === partner.id).map((user) => (
                    <Badge key={user.id} variant="secondary">{user.name || user.email}</Badge>
                  ))}
                  <select
                    className="rounded border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-800 text-gray-900 dark:text-white p-1 text-xs"
                    value=""
                    onChange={(event) => assignUser(event.target.value, partner.id)}
                  >
                    <option value="">Connect partner account...</option>
                    {partnerUsers.filter((user) => user.partner_id !== partner.id).map((user) => (
                      <option key={user.id} value={user.id}>{user.name || user.email}</option>
                    ))}
                  </select>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </div>
  )
}
