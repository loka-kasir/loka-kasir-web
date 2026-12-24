import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Bell, CheckDouble as CheckCheck, Check, Trash as Trash2 } from '@/components/icons/loka'
import toast from 'react-hot-toast'
import Header from '@/components/layout/Header'
import Pagination from '@/components/ui/Pagination'
import Badge from '@/components/ui/Badge'
import { deleteNotification, getNotifications, markAsRead, markAllAsRead } from '@/api/notifications'
import type { Notification } from '@/types'
import { formatDateTime, getErrorMessage } from '@/lib/utils'
import { cn } from '@/lib/utils'
import { notificationRoute } from '@/lib/notificationRoute'
import { t } from '@/lib/i18n'
import { confirmDialog } from '@/lib/confirm'

export default function NotificationsPage() {
  const qc = useQueryClient()
  const navigate = useNavigate()
  const [page, setPage] = useState(1)

  const { data, isLoading } = useQuery({
    queryKey: ['notifications', { page, limit: 15 }],
    queryFn: () => getNotifications({ page, limit: 15 }),
  })

  const markMut = useMutation({
    mutationFn: (id: string) => markAsRead(id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['notifications'] }); qc.invalidateQueries({ queryKey: ['unread-count'] }) },
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  /**
   * Membuka pemberitahuan: tandai sudah dibaca, lalu pergi ke halamannya.
   *
   * Yang tidak punya halaman tujuan berhenti pada langkah pertama — itu memang
   * seluruh isinya.
   */
  const openNotification = (notif: Notification) => {
    if (!notif.is_read) markMut.mutate(notif.id)
    const target = notificationRoute(notif.type)
    if (target) navigate(target)
  }

  const markAllMut = useMutation({
    mutationFn: () => markAllAsRead(),
    onSuccess: () => {
      toast.success(t('notifAllMarkedRead'))
      qc.invalidateQueries({ queryKey: ['notifications'] })
      qc.invalidateQueries({ queryKey: ['unread-count'] })
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  const deleteMut = useMutation({
    mutationFn: (id: string) => deleteNotification(id),
    onSuccess: () => {
      toast.success(t('notifDeleted'))
      qc.invalidateQueries({ queryKey: ['notifications'] })
      qc.invalidateQueries({ queryKey: ['unread-count'] })
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  const handleDelete = async (notif: Notification) => {
    if (!await confirmDialog(t('notifConfirmDelete'), { confirmLabel: t('actionDelete'), danger: true })) return
    deleteMut.mutate(notif.id)
  }

  const notifications = data?.data?.data ?? []
  const pagination = data?.data?.pagination
  const hasUnread = notifications.some((n) => !n.is_read)

  return (
    <div className="flex flex-col h-full min-h-0 min-w-0 overflow-hidden">
      <Header title={t('navNotifications')} subtitle={t('notifPageSubtitle')} />
      <div className="page-content flex-1 min-h-0 min-w-0 overflow-y-auto p-4 md:p-6">
        <div className="bg-card rounded-2xl border border-border">
          <div className="px-5 py-4 border-b border-border flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Bell size={16} className="text-muted-foreground" />
              <span className="text-sm font-medium text-muted-foreground">
                {t('notifCount', { count: pagination?.total ?? 0 })}
              </span>
            </div>
            {hasUnread && (
              <button
                onClick={() => markAllMut.mutate()}
                disabled={markAllMut.isPending}
                className="flex items-center gap-2 text-sm text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 font-medium transition"
              >
                <CheckCheck size={14} />
                {t('notifMarkAllRead')}
              </button>
            )}
          </div>

          {isLoading ? (
            <div className="divide-y divide-border">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="px-5 py-4 flex gap-3">
                  <div className="w-8 h-8 bg-muted rounded-full animate-pulse shrink-0" />
                  <div className="flex-1 space-y-2">
                    <div className="h-4 bg-muted rounded animate-pulse w-2/3" />
                    <div className="h-3 bg-muted rounded animate-pulse w-full" />
                  </div>
                </div>
              ))}
            </div>
          ) : notifications.length === 0 ? (
            <div className="py-12 text-center text-muted-foreground">{t('notifEmpty')}</div>
          ) : (
            <div className="divide-y divide-border">
              {notifications.map((notif: Notification) => (
                <div
                  key={notif.id}
                  role={notificationRoute(notif.type) ? 'link' : undefined}
                  tabIndex={notificationRoute(notif.type) ? 0 : undefined}
                  onClick={() => openNotification(notif)}
                  onKeyDown={(e) => {
                    // Abaikan tombol yang bergelembung dari tombol di dalamnya
                    // (tandai dibaca / hapus) — jangan ikut membuka pemberitahuan.
                    if (e.target !== e.currentTarget) return
                    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openNotification(notif) }
                  }}
                  className={cn(
                    'px-5 py-4 flex gap-3 hover:bg-muted transition-colors',
                    !notif.is_read && 'bg-blue-50/50 dark:bg-blue-500/10',
                    notificationRoute(notif.type) && 'cursor-pointer'
                  )}
                >
                  <div className={cn(
                    'w-8 h-8 rounded-full flex items-center justify-center shrink-0 mt-0.5',
                    notif.is_read ? 'bg-muted' : 'bg-blue-100 dark:bg-blue-500/15'
                  )}>
                    <Bell size={14} className={notif.is_read ? 'text-muted-foreground' : 'text-blue-600 dark:text-blue-400'} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <p className={cn('text-sm font-medium', notif.is_read ? 'text-foreground' : 'text-foreground')}>
                        {notif.title}
                      </p>
                      <div className="flex items-center gap-2 shrink-0">
                        {!notif.is_read && (
                          <button
                            onClick={(e) => { e.stopPropagation(); markMut.mutate(notif.id) }}
                            className="p-1 text-blue-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-500/15 rounded transition"
                            title={t('notifMarkRead')}
                            aria-label={t('notifMarkRead')}
                          >
                            <Check size={13} />
                          </button>
                        )}
                        <button
                          onClick={(e) => { e.stopPropagation(); handleDelete(notif) }}
                          disabled={deleteMut.isPending && deleteMut.variables === notif.id}
                          className="min-h-9 px-2.5 flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-500/15 rounded-lg transition disabled:opacity-40"
                          title={t('notifDelete')}
                          aria-label={t('notifDelete')}
                        >
                          <Trash2 size={15} />
                          <span className="hidden md:inline">{t('notifDelete')}</span>
                        </button>
                        <Badge variant={notif.is_read ? 'gray' : 'blue'} className="text-[11px]">
                          {notif.type}
                        </Badge>
                      </div>
                    </div>
                    <p className="text-sm text-muted-foreground mt-0.5">{notif.body}</p>
                    <p className="text-xs text-muted-foreground mt-1">{formatDateTime(notif.created_at)}</p>
                  </div>
                </div>
              ))}
            </div>
          )}

          <Pagination page={page} total={pagination?.total ?? 0} limit={15} onChange={setPage} />
        </div>
      </div>
    </div>
  )
}
