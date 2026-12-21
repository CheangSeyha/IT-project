'use client';

import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { NotificationItem } from '@/types';
import { Bell, Check, Sparkles, Clock, UserCheck, Server } from 'lucide-react';
import { useLanguage } from '@/lib/i18n';

// The server writes notification titles in English; in Khmer show a title for the notification type instead.
const KM_TITLES: Record<NotificationItem['type'], string> = {
  deadline: 'ជិតផុតកំណត់ដាក់ពាក្យ',
  opportunity: 'ឱកាសថ្មីបានបង្ហោះ',
  request: 'សំណើគណនីកំពុងរង់ចាំ',
  review: 'ការបង្ហោះកំពុងរង់ចាំការពិនិត្យ',
  system: 'ស្ថានភាពម៉ាស៊ីនប្រមូលទិន្នន័យ',
};

interface NotificationDropdownProps {
  notifications: NotificationItem[];
  isOpen: boolean;
  onClose: () => void;
  onMarkAllAsRead: () => void;
  onSelectNotification: (item: NotificationItem) => void;
}

export const NotificationDropdown: React.FC<NotificationDropdownProps> = ({
  notifications,
  isOpen,
  onClose,
  onMarkAllAsRead,
  onSelectNotification,
}) => {
  const { t, isKm } = useLanguage();
  if (!isOpen) return null;

  const unreadCount = notifications.filter(n => !n.read).length;

  const getIcon = (type: string) => {
    switch (type) {
      case 'opportunity':
        return <Sparkles className="w-3.5 h-3.5 text-blue-600" />;
      case 'deadline':
        return <Clock className="w-3.5 h-3.5 text-amber-600" />;
      case 'review':
      case 'request':
        return <UserCheck className="w-3.5 h-3.5 text-purple-600" />;
      default:
        return <Server className="w-3.5 h-3.5 text-emerald-600" />;
    }
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-40" onClick={onClose} />
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: -5 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: -5 }}
        transition={{ duration: 0.15 }}
        className="fixed sm:absolute inset-x-3 sm:inset-x-auto sm:right-0 top-16 sm:top-auto sm:mt-2 w-auto sm:w-96 max-w-[calc(100vw-1.5rem)] bg-white rounded-3xl shadow-2xl border border-slate-200/90 z-50 overflow-hidden"
      >
        <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/80">
          <div className="flex items-center space-x-2">
            <Bell className="w-4 h-4 text-blue-600" />
            <span className="text-xs font-bold text-slate-900">{t('Notifications & Alerts', 'ការជូនដំណឹង')}</span>
            {unreadCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 text-[0.7rem] font-bold">
                {t(`${unreadCount} new`, `ថ្មី ${unreadCount}`)}
              </span>
            )}
          </div>
          {unreadCount > 0 && (
            <button
              onClick={onMarkAllAsRead}
              className="text-[0.75rem] font-bold text-blue-600 hover:text-blue-800 flex items-center space-x-1"
            >
              <Check className="w-3 h-3" />
              <span>{t('Mark all read', 'សម្គាល់ថាបានអានទាំងអស់')}</span>
            </button>
          )}
        </div>

        <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
          {notifications.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-400">{t('No notifications at this time', 'មិនមានការជូនដំណឹងនៅពេលនេះទេ')}</div>
          ) : (
            notifications.map(item => (
              <div
                key={item.id}
                onClick={() => {
                  onSelectNotification(item);
                  onClose();
                }}
                className={`p-3.5 flex items-start space-x-3 cursor-pointer hover:bg-slate-50 transition-colors ${
                  !item.read ? 'bg-blue-50/40' : ''
                }`}
              >
                <div className="p-2 rounded-xl bg-slate-100 shrink-0 mt-0.5">
                  {getIcon(item.type)}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <h5 className="text-xs font-bold text-slate-900 truncate">{isKm ? KM_TITLES[item.type] ?? item.title : item.title}</h5>
                    <span className="text-[0.7rem] text-slate-400 font-medium">{item.timestamp}</span>
                  </div>
                  <p className="text-[0.75rem] text-slate-600 mt-0.5 line-clamp-2 leading-relaxed">
                    {item.message}
                  </p>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="p-2.5 bg-slate-50 border-t border-slate-100 text-center">
          <span className="text-[0.7rem] font-semibold text-slate-400">
            {t('Automated Crawler Match & Real-time Alert Engine', 'ប្រព័ន្ធជូនដំណឹងស្វ័យប្រវត្តតាមការប្រមូលទិន្នន័យ')}
          </span>
        </div>
      </motion.div>
    </AnimatePresence>
  );
};
