import React from 'react';
import { ChevronDown } from 'lucide-react';
import { Language } from '@/types';

interface FaqSectionProps {
  language?: Language;
}

// Every answer describes what the app does today (see backend/app and the frontend README).
const FAQ_ITEMS = [
  {
    qEn: 'Is OpportunityHub free?',
    qKm: 'តើ OpportunityHub ឥតគិតថ្លៃទេ?',
    aEn: 'Yes. Browsing, saving, tracking and applying are free for students. You can browse without an account.',
    aKm: 'បាទ/ចាស។ ការមើល រក្សាទុក តាមដាន និងដាក់ពាក្យ គឺឥតគិតថ្លៃសម្រាប់សិស្ស។ អ្នកអាចមើលដោយមិនចាំបាច់មានគណនី។',
  },
  {
    qEn: 'Where do the listings come from?',
    qKm: 'តើឱកាសទាំងនេះមកពីណា?',
    aEn: 'Some are collected from public job and scholarship feeds that allow it (we follow each site’s robots.txt). Others are posted by teachers and career staff. Listings checked by staff carry a blue “verified” mark.',
    aKm: 'ខ្លះត្រូវបានប្រមូលពីប្រភពការងារ និងអាហារូបករណ៍សាធារណៈដែលអនុញ្ញាត (យើងគោរព robots.txt របស់គេហទំព័រនីមួយៗ)។ ខ្លះទៀតប្រកាសដោយគ្រូ និងបុគ្គលិកផ្នែកអាជីព។ ឱកាសដែលបុគ្គលិកបានពិនិត្យ មានសញ្ញា “បានផ្ទៀងផ្ទាត់” ពណ៌ខៀវ។',
  },
  {
    qEn: 'How is my match score worked out?',
    qKm: 'តើពិន្ទុត្រូវគ្នារបស់ខ្ញុំគណនាយ៉ាងដូចម្តេច?',
    aEn: 'We compare the listing with your profile: skills count for 60%, field of study 25% and education level 15%. Add these to your profile (or upload your CV to suggest skills) to see scores.',
    aKm: 'យើងប្រៀបធៀបឱកាសជាមួយប្រវត្តិរូបរបស់អ្នក៖ ជំនាញ ៦០% ជំនាញសិក្សា ២៥% និងកម្រិតសិក្សា ១៥%។ បន្ថែមព័ត៌មានទាំងនេះក្នុងប្រវត្តិរូប (ឬផ្ទុក CV ដើម្បីណែនាំជំនាញ) ដើម្បីមើលពិន្ទុ។',
  },
  {
    qEn: 'Can I keep track of deadlines?',
    qKm: 'តើខ្ញុំអាចតាមដានថ្ងៃផុតកំណត់បានទេ?',
    aEn: 'Every listing shows how many days are left. Save or track a listing and it appears in My applications, where you can move it from Saved to Applied, Interviewing and Offered.',
    aKm: 'ឱកាសនីមួយៗបង្ហាញចំនួនថ្ងៃដែលនៅសល់។ រក្សាទុក ឬតាមដានឱកាស នោះវានឹងបង្ហាញក្នុង “ពាក្យសុំរបស់ខ្ញុំ” ដែលអ្នកអាចប្តូរពី បានរក្សាទុក ទៅ បានដាក់ពាក្យ សម្ភាសន៍ និងទទួលបានការផ្តល់ជូន។',
  },
  {
    qEn: 'I’m a teacher or career officer. How do I post?',
    qKm: 'ខ្ញុំជាគ្រូ ឬមន្ត្រីអាជីព។ តើខ្ញុំប្រកាសដោយរបៀបណា?',
    aEn: 'Create an account and choose Teacher or Career staff. An admin approves the request; until then you use the site as a student. Once approved, use “Post opportunity” in the top bar.',
    aKm: 'បង្កើតគណនី ហើយជ្រើសរើស គ្រូ ឬ បុគ្គលិកអាជីព។ អ្នកគ្រប់គ្រងនឹងអនុម័តសំណើ ក្នុងពេលនោះអ្នកប្រើជាសិស្ស។ បន្ទាប់ពីអនុម័ត សូមប្រើប៊ូតុង “ប្រកាសឱកាស” នៅរបារខាងលើ។',
  },
];

/** Plain <details> elements: keyboard and screen-reader friendly with no script. */
export const FaqSection: React.FC<FaqSectionProps> = ({ language = 'en' }) => {
  const km = language === 'km';
  return (
    <section className="py-16 bg-paper">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
        <h2 className="text-2xl sm:text-3xl font-bold text-ink">{km ? 'សំណួរញឹកញាប់' : 'Questions people ask'}</h2>
        <div className="mt-6 divide-y divide-line border-y border-line">
          {FAQ_ITEMS.map((item, i) => (
            <details key={item.qEn} className="group py-4" open={i === 0}>
              <summary className="flex items-center justify-between gap-4 cursor-pointer list-none text-base font-semibold text-ink [&::-webkit-details-marker]:hidden">
                {km ? item.qKm : item.qEn}
                <ChevronDown className="w-5 h-5 text-muted shrink-0 transition-transform group-open:rotate-180" aria-hidden />
              </summary>
              <p className="mt-2 text-muted max-w-prose">{km ? item.aKm : item.aEn}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
};
