from datetime import datetime, timedelta
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession
from app.core.security import get_password_hash
from app.models.user import User, UserRole
from app.models.opportunity import Opportunity, OpportunityCategory, LocationType, WorkFormat
from app.models.scraper import ScraperSource, ScraperStatus
from app.models.tracking import CuratedCollection


async def _sync_researched_sources(db: AsyncSession):
    """Ensure researched centralized sources across social media, platforms, embassies, and universities exist."""
    now = datetime.utcnow()
    researched_sources = [
        {
            "name": "CamHR Career Portal",
            "target_url": "https://www.camhr.com/jobs",
            "source_type": "job_platform",
            "platform_name": "CamHR",
            "category": "job",
            "location_type": "local",
            "schedule_interval": "Every 6 hours",
            "description": "Leading Cambodian job board indexing corporate, banking, and software engineering roles.",
            "items_scraped_total": 142,
        },
        {
            "name": "BongThom Classifieds & NGO Careers",
            "target_url": "https://www.bongthom.com/jobs",
            "source_type": "job_platform",
            "platform_name": "BongThom",
            "category": "job",
            "location_type": "local",
            "schedule_interval": "Every 6 hours",
            "description": "Trusted Cambodia career & NGO vacancy board covering Phnom Penh and provinces.",
            "items_scraped_total": 98,
        },
        {
            "name": "Jobify Cambodia Tech & Internships",
            "target_url": "https://jobify.works/jobs",
            "source_type": "job_platform",
            "platform_name": "Jobify Cambodia",
            "category": "internship",
            "location_type": "local",
            "schedule_interval": "Every 6 hours",
            "description": "Cambodia's IT & tech-focused job and internship matching platform.",
            "items_scraped_total": 64,
        },
        {
            "name": "Khmer24 Jobs & Entry Careers",
            "target_url": "https://www.khmer24.com/en/jobs.html",
            "source_type": "job_platform",
            "platform_name": "Khmer24",
            "category": "job",
            "location_type": "local",
            "schedule_interval": "Every 12 hours",
            "description": "High-volume local job classifieds across retail, marketing, admin, and IT.",
            "items_scraped_total": 75,
        },
        {
            "name": "LinkedIn Cambodia Tech & Internships",
            "target_url": "https://www.linkedin.com/jobs/jobs-in-cambodia/",
            "source_type": "social_media",
            "platform_name": "LinkedIn",
            "category": "internship",
            "location_type": "local",
            "schedule_interval": "Every 6 hours",
            "description": "Professional network feed for multinational internships, tech careers, and graduate programs.",
            "items_scraped_total": 83,
        },
        {
            "name": "MoEYS Cambodia Official Facebook",
            "target_url": "https://www.facebook.com/moeys.gov.kh",
            "source_type": "social_media",
            "platform_name": "Facebook",
            "category": "scholarship",
            "location_type": "international",
            "schedule_interval": "Daily",
            "description": "Ministry of Education, Youth and Sport announcements on bilateral scholarships and national fellowships.",
            "items_scraped_total": 44,
        },
        {
            "name": "Cambodia Scholarship & Opportunity Telegram",
            "target_url": "https://t.me/s/cambodiascholarships",
            "source_type": "social_media",
            "platform_name": "Telegram",
            "category": "scholarship",
            "location_type": "international",
            "schedule_interval": "Every 3 hours",
            "description": "Curated Telegram channel sharing verified local & overseas scholarships, exchange programs, and grants.",
            "items_scraped_total": 57,
        },
        {
            "name": "Impact Hub Phnom Penh Community",
            "target_url": "https://www.facebook.com/ImpactHubPhnomPenh",
            "source_type": "social_media",
            "platform_name": "Facebook",
            "category": "upskilling",
            "location_type": "local",
            "schedule_interval": "Daily",
            "description": "Startup incubators, youth fellowships, hackathons, and entrepreneurship bootcamps in Cambodia.",
            "items_scraped_total": 29,
        },
        {
            "name": "CADT & University Tech Notices",
            "target_url": "https://cadt.edu.kh/announcements",
            "source_type": "university",
            "platform_name": "CADT",
            "category": "upskilling",
            "location_type": "local",
            "schedule_interval": "Daily",
            "description": "Cambodia Academy of Digital Technology AI bootcamps, labs, and research assistantships.",
            "items_scraped_total": 35,
        },
        {
            "name": "RUPP Career & Research Center",
            "target_url": "https://www.rupp.edu.kh/",
            "source_type": "university",
            "platform_name": "RUPP",
            "category": "school_work",
            "location_type": "local",
            "schedule_interval": "Daily",
            "description": "Royal University of Phnom Penh faculty research roles, student assistantships, and workshops.",
            "items_scraped_total": 26,
        },
        {
            "name": "CJCC Cambodia-Japan Cooperation Center",
            "target_url": "https://www.cjcc.edu.kh/",
            "source_type": "university",
            "platform_name": "CJCC",
            "category": "upskilling",
            "location_type": "local",
            "schedule_interval": "Weekly",
            "description": "Business courses, Japanese career fairs, and SME upskilling workshops.",
            "items_scraped_total": 22,
        },
        {
            "name": "UK Chevening Cambodia Board",
            "target_url": "https://www.chevening.org/scholarship/cambodia/",
            "source_type": "scholarship_portal",
            "platform_name": "Chevening UK",
            "category": "scholarship",
            "location_type": "international",
            "schedule_interval": "Weekly",
            "description": "Fully funded UK Government Master's degree scholarships for Cambodian emerging leaders.",
            "items_scraped_total": 12,
        },
        {
            "name": "Embassy of Japan MEXT Gateway",
            "target_url": "https://www.kh.emb-japan.go.jp/itpr_en/mext_postgrad.html",
            "source_type": "scholarship_portal",
            "platform_name": "MEXT Japan",
            "category": "scholarship",
            "location_type": "international",
            "schedule_interval": "Weekly",
            "description": "Japanese Government (MEXT) undergraduate and postgraduate research scholarships.",
            "items_scraped_total": 18,
        },
        {
            "name": "Australia Awards Cambodia",
            "target_url": "https://www.australiaawardscambodia.org/",
            "source_type": "scholarship_portal",
            "platform_name": "Australia Awards",
            "category": "scholarship",
            "location_type": "international",
            "schedule_interval": "Weekly",
            "description": "DFAT long-term development Master's scholarships for Cambodian professionals.",
            "items_scraped_total": 15,
        },
        {
            "name": "U.S. Embassy Cambodia & YSEALI",
            "target_url": "https://kh.usembassy.gov/education-culture/",
            "source_type": "government",
            "platform_name": "U.S. Embassy / YSEALI",
            "category": "scholarship",
            "location_type": "international",
            "schedule_interval": "Weekly",
            "description": "YSEALI Academic & Professional Fellowships, Fulbright, and SUSI exchange opportunities.",
            "items_scraped_total": 21,
        },
    ]

    existing_res = await db.execute(select(ScraperSource))
    existing_by_url = {s.target_url: s for s in existing_res.scalars().all()}

    for item in researched_sources:
        existing = existing_by_url.get(item["target_url"])
        if existing:
            if existing.platform_name == "Web Portal" or not existing.description:
                existing.source_type = item["source_type"]
                existing.platform_name = item["platform_name"]
                existing.description = item["description"]
        else:
            db.add(
                ScraperSource(
                    name=item["name"],
                    target_url=item["target_url"],
                    source_type=item["source_type"],
                    platform_name=item["platform_name"],
                    category=item["category"],
                    location_type=item["location_type"],
                    schedule_interval=item["schedule_interval"],
                    description=item["description"],
                    last_run_at=now - timedelta(hours=4),
                    status=ScraperStatus.ACTIVE,
                    items_scraped_total=item["items_scraped_total"],
                )
            )
    await db.commit()


async def _seed_curated_collections(db: AsyncSession):
    # Seed curated collections once a teacher exists (works on first and later starts).
    cur_res = await db.execute(select(CuratedCollection).limit(1))
    if not cur_res.scalars().first():
        teacher_res = await db.execute(select(User).where(User.role == UserRole.TEACHER))
        teacher = teacher_res.scalars().first()
        if teacher:
            initial_collections = [
                CuratedCollection(
                    teacher_id=teacher.id,
                    title="Top 2027 International Scholarships for IT Graduates",
                    target_group="Year 4 Undergraduate Students",
                    description="Curated list of fully funded Master's fellowships (Chevening, MEXT, Australia Awards) with visa sponsorship and English proficiency criteria.",
                ),
                CuratedCollection(
                    teacher_id=teacher.id,
                    title="High-Priority Software & AI Summer Internships (Cambodia)",
                    target_group="Year 2 & 3 Computer Science Cohort",
                    description="Verified tech internships in Phnom Penh with established engineering mentors and competitive stipends.",
                ),
            ]
            # Only listings that still exist (a later start may run after some were deleted).
            existing = set((await db.execute(select(Opportunity.id))).scalars())
            for collection, ids in zip(initial_collections, [(6, 7, 8), (1, 3, 5)]):
                collection.set_opportunities([i for i in ids if i in existing])
            db.add_all(initial_collections)
            await db.commit()


# Seeded listings that were "posted" by a demo account rather than crawled.
SEED_OWNERS = {
    "Faculty Academic Bulletin": UserRole.TEACHER,
    "University Career Board": UserRole.STAFF,
}


async def _assign_seed_owners(db: AsyncSession):
    """Give seeded teacher/staff listings an owner so "My Postings" has data.

    Runs on a fresh seed, and once on an older database when created_by is first added.
    """
    for source_name, role in SEED_OWNERS.items():
        owner = (await db.execute(select(User).where(User.role == role).order_by(User.id))).scalars().first()
        if owner:
            await db.execute(
                update(Opportunity)
                .where(Opportunity.source_name == source_name, Opportunity.created_by.is_(None))
                .values(created_by=owner.id)
            )
    await db.commit()


async def seed_initial_data(db: AsyncSession, backfill_owners: bool = False):
    await _sync_researched_sources(db)
    # Check if data already exists
    res = await db.execute(select(User).limit(1))
    if res.scalars().first():
        if backfill_owners:
            await _assign_seed_owners(db)
        await _seed_curated_collections(db)
        return  # Database already seeded

    # 1. Seed Users
    users = [
        User(
            email="student@opphub.kh",
            hashed_password=get_password_hash("password123"),
            full_name="Sokha Chan",
            role=UserRole.STUDENT,
            field_of_study="Computer Science & Engineering",
            education_level="Bachelor Year 4",
            skills="Python, React, TypeScript, SQL",
        ),
        User(
            email="teacher@opphub.kh",
            hashed_password=get_password_hash("password123"),
            full_name="Prof. David Kim",
            role=UserRole.TEACHER,
            field_of_study="Information Technology",
            education_level="Doctorate",
        ),
        User(
            email="staff@opphub.kh",
            hashed_password=get_password_hash("password123"),
            full_name="Bopha Chea",
            role=UserRole.STAFF,
            field_of_study="University Career Center",
        ),
        User(
            email="admin@opphub.kh",
            hashed_password=get_password_hash("password123"),
            full_name="System Administrator",
            role=UserRole.ADMIN,
        ),
    ]
    db.add_all(users)
    await db.flush()

    # 2. Seed Opportunities
    now = datetime.utcnow()
    opportunities = [
        # Local Jobs
        Opportunity(
            title="Senior Full-Stack Developer (FastAPI & Next.js)",
            organization="Wing Bank (Cambodia) Plc",
            category=OpportunityCategory.JOB,
            location_type=LocationType.LOCAL,
            country="Cambodia",
            province_city="Phnom Penh",
            work_format=WorkFormat.HYBRID,
            field_of_study="Information Technology",
            education_level="Bachelor's Degree",
            description="Leading development of fintech payment APIs and modern responsive portals for nationwide banking operations.",
            requirements="3+ years of experience with Python/FastAPI and modern React/Next.js frameworks. Knowledge of PostgreSQL and microservices.",
            skills="Python, FastAPI, Next.js, PostgreSQL, Docker",
            salary_or_funding="$1,200 - $2,000 / month",
            local_benefits="NSSF Health Coverage, 13th Month Salary, Performance Bonus, Annual Retreat",
            visa_sponsorship=False,
            language_requirements="Khmer and Professional English",
            deadline=now + timedelta(days=25),
            source_url="https://www.camhr.com/jobs/wing-fullstack",
            source_name="CamHR",
            is_verified=True,
        ),
        Opportunity(
            title="Mobile Application Engineer (Flutter)",
            organization="ABA Bank",
            category=OpportunityCategory.JOB,
            location_type=LocationType.LOCAL,
            country="Cambodia",
            province_city="Phnom Penh",
            work_format=WorkFormat.ON_SITE,
            field_of_study="Software Engineering",
            education_level="Bachelor's Degree",
            description="Work with Cambodia's leading mobile banking team to design high-throughput, secure financial transactions.",
            requirements="Solid knowledge of Flutter/Dart, state management (Bloc/Provider), and mobile security protocols.",
            skills="Flutter, Dart, REST API, Git, Mobile Security",
            salary_or_funding="$900 - $1,600 / month",
            local_benefits="NSSF, Staff Loan Program, Health & Accident Insurance",
            visa_sponsorship=False,
            language_requirements="Khmer, English",
            deadline=now + timedelta(days=18),
            source_url="https://www.ababank.com/careers/mobile-dev",
            source_name="BongThom Careers",
            is_verified=True,
        ),
        # Local Internships
        Opportunity(
            title="Software Engineering Intern (Summer 2027)",
            organization="Morodok Tech Solutions",
            category=OpportunityCategory.INTERNSHIP,
            location_type=LocationType.LOCAL,
            country="Cambodia",
            province_city="Phnom Penh",
            work_format=WorkFormat.HYBRID,
            field_of_study="Computer Science",
            education_level="Undergraduate (Year 3 or 4)",
            description="Hands-on internship building cloud web applications, unit testing, and contributing to live client projects.",
            requirements="Familiarity with JavaScript/TypeScript, HTML/CSS, and basic database principles.",
            skills="JavaScript, React, Git, Team Collaboration",
            salary_or_funding="$300 - $450 / month stipend",
            local_benefits="Mentorship program, free lunch, certificate of completion",
            visa_sponsorship=False,
            language_requirements="Khmer & conversational English",
            deadline=now + timedelta(days=12),
            source_url="https://morodok.tech/internships",
            source_name="University Career Board",
            is_verified=True,
        ),
        Opportunity(
            title="Digital Marketing & Content Intern",
            organization="Siem Reap Tourism Innovation Hub",
            category=OpportunityCategory.INTERNSHIP,
            location_type=LocationType.LOCAL,
            country="Cambodia",
            province_city="Siem Reap",
            work_format=WorkFormat.ON_SITE,
            field_of_study="Media & Communications",
            education_level="High School or University Student",
            description="Create engaging digital storytelling campaigns promoting cultural heritage and sustainable tourism.",
            requirements="Creativity, familiarity with Canva or Adobe Suite, social media savvy.",
            skills="Canva, Copywriting, Social Media, Photography",
            salary_or_funding="$250 / month + transportation allowance",
            local_benefits="NSSF, flexible exam schedule",
            visa_sponsorship=False,
            language_requirements="Khmer, English",
            deadline=now + timedelta(days=8),
            source_url="https://angkorhub.kh/internships",
            source_name="BongThom Careers",
            is_verified=True,
        ),
        # Local Upskilling
        Opportunity(
            title="Cambodia AI & Cloud Fundamentals Bootcamp",
            organization="CADT (Cambodia Academy of Digital Technology)",
            category=OpportunityCategory.UPSKILLING,
            location_type=LocationType.LOCAL,
            country="Cambodia",
            province_city="Phnom Penh",
            work_format=WorkFormat.HYBRID,
            field_of_study="Data Science & Artificial Intelligence",
            education_level="Open to All Students & Professionals",
            description="Intensive 12-week program covering machine learning algorithms, cloud pipelines, and generative AI application design.",
            requirements="Basic programming proficiency in Python.",
            skills="Python, Machine Learning, AWS, Prompt Engineering",
            salary_or_funding="100% Fully Sponsored by MoEYS & MPTC Grant",
            local_benefits="Official Government Certification, Job Placement Assistance",
            visa_sponsorship=False,
            language_requirements="Khmer & English",
            deadline=now + timedelta(days=15),
            source_url="https://cadt.edu.kh/programs/ai-bootcamp",
            source_name="CADT Official",
            is_verified=True,
        ),
        Opportunity(
            title="Practical Cybersecurity & Ethical Hacking",
            organization="RUPP IT Center & CamCERT",
            category=OpportunityCategory.UPSKILLING,
            location_type=LocationType.LOCAL,
            country="Cambodia",
            province_city="Phnom Penh",
            work_format=WorkFormat.ON_SITE,
            field_of_study="Cybersecurity & Networking",
            education_level="Vocational or Bachelor",
            description="Weekend executive training on network penetration testing, digital forensics, and defensive security.",
            requirements="Familiarity with Linux command line and TCP/IP networking.",
            skills="Linux, Wireshark, Penetration Testing, Network Security",
            salary_or_funding="50% Academic Subsidy ($150 fee)",
            local_benefits="Lab access, Industry-recognized credential",
            visa_sponsorship=False,
            language_requirements="Khmer, English",
            deadline=now + timedelta(days=20),
            source_url="https://rupp.edu.kh/it-center/cybersecurity",
            source_name="RUPP Career Board",
            is_verified=True,
        ),
        # Academic & School Work Opportunities (Posted by Faculty / Teacher)
        Opportunity(
            title="Faculty Research Assistant & Academic Capstone: Khmer NLP & LLMs",
            organization="Faculty of Computer Science & Engineering",
            category=OpportunityCategory.SCHOOL_WORK,
            location_type=LocationType.LOCAL,
            country="Cambodia",
            province_city="Phnom Penh",
            work_format=WorkFormat.HYBRID,
            field_of_study="Computer Science & Artificial Intelligence",
            education_level="Undergraduate (Year 3 or 4)",
            description="Undergraduate research and school work position assisting Prof. David Kim on transformer-based Khmer semantic analysis and OCR parsing. Qualifies for 6 academic course credits and research stipend.",
            requirements="Enrolled in Year 3 or 4 CS/IT. Strong interest in Python, Natural Language Processing, and PyTorch.",
            skills="Python, NLP, PyTorch, Khmer Script Processing, Git",
            salary_or_funding="6 Academic Course Credits + $250 / month Research Stipend",
            local_benefits="Faculty recommendation letter, lab access, co-author credit on conference paper",
            visa_sponsorship=False,
            language_requirements="Khmer & English",
            deadline=now + timedelta(days=21),
            source_url="https://cadt.edu.kh/faculty-research/khmer-nlp",
            source_name="Faculty Academic Bulletin",
            is_verified=True,
        ),
        Opportunity(
            title="University Lab Assistant & Student Mentorship Program",
            organization="Department of Information Technology",
            category=OpportunityCategory.SCHOOL_WORK,
            location_type=LocationType.LOCAL,
            country="Cambodia",
            province_city="Phnom Penh",
            work_format=WorkFormat.ON_SITE,
            field_of_study="Information Technology",
            education_level="Undergraduate Student",
            description="Assist faculty instructors in laboratory sessions for Year 1 and 2 students in Web Development and Database systems. Great for students wanting to reinforce their foundations.",
            requirements="Completed Data Structures and Database Systems courses with grade B+ or above.",
            skills="Mentorship, React, SQL, Teaching, Problem Solving",
            salary_or_funding="3 Academic Credits + $180 / month Tuition Subsidy",
            local_benefits="Department Certificate of Merit, Priority Thesis Supervisor Selection",
            visa_sponsorship=False,
            language_requirements="Khmer",
            deadline=now + timedelta(days=16),
            source_url="https://cadt.edu.kh/lab-assistant",
            source_name="Faculty Academic Bulletin",
            is_verified=True,
        ),
        # International Scholarships
        Opportunity(
            title="Chevening Master's Scholarship 2027",
            organization="UK Foreign, Commonwealth and Development Office",
            category=OpportunityCategory.SCHOLARSHIP,
            location_type=LocationType.INTERNATIONAL,
            country="United Kingdom",
            province_city="London / Multiple Cities",
            work_format=WorkFormat.ON_SITE,
            field_of_study="All Fields (STEM, Policy, Economics, Tech)",
            education_level="Postgraduate / Master's Degree",
            description="The UK government's flagship global scholarship program for emerging leaders to pursue a one-year Master's degree at any UK university.",
            requirements="Bachelor's degree with strong academic record, 2+ years of professional work experience, leadership potential.",
            skills="Academic Writing, Research, Leadership, Critical Thinking",
            salary_or_funding="Fully Funded (Full tuition, £1,400 monthly living allowance, return airfare, arrival allowance)",
            local_benefits=None,
            visa_sponsorship=True,
            language_requirements="IELTS Academic 6.5+ or equivalent",
            deadline=now + timedelta(days=45),
            source_url="https://www.chevening.org/scholarship/cambodia/",
            source_name="British Embassy Phnom Penh",
            is_verified=True,
        ),
        Opportunity(
            title="MEXT Japanese Government Postgraduate Research Scholarship",
            organization="Ministry of Education, Culture, Sports, Science and Technology (Japan)",
            category=OpportunityCategory.SCHOLARSHIP,
            location_type=LocationType.INTERNATIONAL,
            country="Japan",
            province_city="Tokyo / Kyoto / Osaka",
            work_format=WorkFormat.ON_SITE,
            field_of_study="Science, Technology, Engineering, Agriculture",
            education_level="Master's / PhD",
            description="Prestigious full government fellowship to conduct graduate research and earn Master's or Doctoral degrees at top national universities in Japan.",
            requirements="Cambodian citizen, under 35 years of age, holding a recognized Bachelor's degree with strong GPA.",
            skills="Research Methodology, Japanese or English Language, STEM Foundations",
            salary_or_funding="Fully Funded (Full tuition waiver, ¥144,000/month stipend, round-trip flight ticket)",
            local_benefits=None,
            visa_sponsorship=True,
            language_requirements="English (TOEFL/IELTS) or Japanese (JLPT N2+)",
            deadline=now + timedelta(days=30),
            source_url="https://www.kh.emb-japan.go.jp/itpr_en/mext_postgrad.html",
            source_name="Embassy of Japan in Cambodia",
            is_verified=True,
        ),
        Opportunity(
            title="Australia Awards Scholarships (Intake 2027)",
            organization="Australian Department of Foreign Affairs and Trade (DFAT)",
            category=OpportunityCategory.SCHOLARSHIP,
            location_type=LocationType.INTERNATIONAL,
            country="Australia",
            province_city="Melbourne / Sydney / Canberra",
            work_format=WorkFormat.ON_SITE,
            field_of_study="Digital Economy, Public Health, Environmental Science, Education",
            education_level="Master's Degree",
            description="Long-term development awards that provide opportunities for Cambodian professionals to study at top Australian universities.",
            requirements="Minimum 2 years relevant work experience in Cambodia, commitment to return and contribute to national development.",
            skills="Policy Analysis, Sustainability, Leadership, Cross-cultural Communications",
            salary_or_funding="Fully Funded (100% Tuition fees, return air travel, establishment allowance, contribution to living expenses AUD 30,000/yr)",
            local_benefits=None,
            visa_sponsorship=True,
            language_requirements="IELTS 6.5 (no band below 6.0)",
            deadline=now + timedelta(days=60),
            source_url="https://www.australiaawardscambodia.org/",
            source_name="Australian Embassy Cambodia",
            is_verified=True,
        ),
        # International Internships & Jobs
        Opportunity(
            title="Global Software Engineering Internship (Summer Cohort)",
            organization="Grab Regional Tech HQ",
            category=OpportunityCategory.INTERNSHIP,
            location_type=LocationType.INTERNATIONAL,
            country="Singapore",
            province_city="Singapore",
            work_format=WorkFormat.HYBRID,
            field_of_study="Computer Science or Software Engineering",
            education_level="Bachelor's Student",
            description="Join Grab's core engineering teams working on distributed payment pipelines and hyper-local mapping services across Southeast Asia.",
            requirements="Strong foundations in data structures, algorithms, and one systems language (Go, Java, Python).",
            skills="Go, Python, Distributed Systems, Algorithms, Git",
            salary_or_funding="SGD $2,500 / month + Flight subsidy",
            local_benefits=None,
            visa_sponsorship=True,
            language_requirements="Fluent English",
            deadline=now + timedelta(days=35),
            source_url="https://grab.careers/internships-tech",
            source_name="Grab Careers",
            is_verified=True,
        ),
        Opportunity(
            title="Remote Junior Data Engineer",
            organization="ASEAN Insights Analytics Ltd",
            category=OpportunityCategory.JOB,
            location_type=LocationType.INTERNATIONAL,
            country="Remote (ASEAN)",
            province_city="Remote",
            work_format=WorkFormat.REMOTE,
            field_of_study="Data Engineering or Computer Science",
            education_level="Bachelor or equivalent",
            description="Build scalable ETL data pipelines, manage Postgres/BigQuery tables, and clean data for enterprise intelligence reports.",
            requirements="Proficiency in SQL, Python, and automated data ingestion scripts.",
            skills="SQL, Python, ETL, Airflow, BigQuery",
            salary_or_funding="$900 - $1,500 / month",
            local_benefits="Flexible hours, equipment allowance, remote stipend",
            visa_sponsorship=False,
            language_requirements="English",
            deadline=now + timedelta(days=22),
            source_url="https://aseaninsights.io/jobs/data-eng",
            source_name="RemoteAsia Board",
            is_verified=True,
        ),
    ]
    db.add_all(opportunities)

    # 3. Scraper Sources are synced by _sync_researched_sources(db) above

    await db.commit()

    await _assign_seed_owners(db)
    await _seed_curated_collections(db)
