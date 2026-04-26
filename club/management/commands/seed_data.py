from django.core.management.base import BaseCommand
from club.models import Player, Event, Availability


class Command(BaseCommand):
    help = 'Seed the database with the initial sample players and events'

    def add_arguments(self, parser):
        parser.add_argument('--flush', action='store_true', help='Delete all existing data before seeding')

    def handle(self, *args, **options):
        if options['flush']:
            Player.objects.all().delete()
            Event.objects.all().delete()
            self.stdout.write(self.style.WARNING('Existing data deleted.'))
        elif Player.objects.exists():
            self.stdout.write(self.style.WARNING('Data already exists. Use --flush to reseed.'))
            return

        players_data = [
            # Original 8
            dict(name="Adam Johnson",    age=22, position="Setter",               skill_level="Advanced",     email="adam.j@email.com",    phone="555-0101", emergency_name="Sarah Johnson",   emergency_phone="555-0102", attendance=0.92, performance=85, skill_serving=85, skill_passing=80, skill_setting=95, skill_blocking=70, skill_attacking=75),
            dict(name="Sarah Williams",  age=20, position="Libero",               skill_level="Elite",        email="sarah.w@email.com",   phone="555-0201", emergency_name="Mike Williams",   emergency_phone="555-0202", attendance=0.95, performance=90, skill_serving=80, skill_passing=95, skill_setting=70, skill_blocking=60, skill_attacking=65),
            dict(name="Karim Zarzour",   age=19, position="Middle Blocker",       skill_level="Advanced",     email="karim.z@email.com",   phone="555-0301", emergency_name="Rana Zarzour",    emergency_phone="555-0302", attendance=0.88, performance=82, skill_serving=75, skill_passing=70, skill_setting=60, skill_blocking=90, skill_attacking=85),
            dict(name="Lina Hassan",     age=21, position="Outside Hitter",       skill_level="Advanced",     email="lina.h@email.com",    phone="555-0401", emergency_name="Omar Hassan",     emergency_phone="555-0402", attendance=0.90, performance=87, skill_serving=85, skill_passing=80, skill_setting=70, skill_blocking=75, skill_attacking=92),
            dict(name="Omar Khalil",     age=23, position="Opposite",             skill_level="Elite",        email="omar.k@email.com",    phone="555-0501", emergency_name="Fatima Khalil",   emergency_phone="555-0502", attendance=0.87, performance=88, skill_serving=88, skill_passing=75, skill_setting=65, skill_blocking=85, skill_attacking=95),
            dict(name="Rana Mansour",    age=20, position="Middle Blocker",       skill_level="Intermediate", email="rana.m@email.com",    phone="555-0601", emergency_name="Ali Mansour",     emergency_phone="555-0602", attendance=0.85, performance=78, skill_serving=70, skill_passing=72, skill_setting=60, skill_blocking=88, skill_attacking=80),
            dict(name="Fadel Saleh",     age=22, position="Outside Hitter",       skill_level="Advanced",     email="fadel.s@email.com",   phone="555-0701", emergency_name="Layla Saleh",     emergency_phone="555-0702", attendance=0.93, performance=86, skill_serving=82, skill_passing=84, skill_setting=68, skill_blocking=78, skill_attacking=90),
            dict(name="Jad Eido",        age=21, position="Defensive Specialist", skill_level="Advanced",     email="jad.e@email.com",     phone="555-0801", emergency_name="Rima Eido",       emergency_phone="555-0802", attendance=0.91, performance=84, skill_serving=78, skill_passing=92, skill_setting=72, skill_blocking=65, skill_attacking=70),
            # 15 new test players
            dict(name="Maya Nasser",     age=24, position="Setter",               skill_level="Elite",        email="maya.n@email.com",    phone="555-0901", emergency_name="Hana Nasser",     emergency_phone="555-0902", attendance=0.96, performance=93, skill_serving=90, skill_passing=85, skill_setting=97, skill_blocking=72, skill_attacking=78),
            dict(name="Tarek Barakat",   age=25, position="Opposite",             skill_level="Advanced",     email="tarek.b@email.com",   phone="555-1001", emergency_name="Nour Barakat",    emergency_phone="555-1002", attendance=0.80, performance=80, skill_serving=83, skill_passing=70, skill_setting=60, skill_blocking=80, skill_attacking=91),
            dict(name="Nadia Farah",     age=18, position="Libero",               skill_level="Intermediate", email="nadia.f@email.com",   phone="555-1101", emergency_name="Sami Farah",      emergency_phone="555-1102", attendance=0.78, performance=72, skill_serving=65, skill_passing=88, skill_setting=55, skill_blocking=50, skill_attacking=58),
            dict(name="Ziad Khoury",     age=26, position="Middle Blocker",       skill_level="Elite",        email="ziad.k@email.com",    phone="555-1201", emergency_name="Lara Khoury",     emergency_phone="555-1202", attendance=0.89, performance=91, skill_serving=80, skill_passing=74, skill_setting=62, skill_blocking=96, skill_attacking=88),
            dict(name="Hala Rizk",       age=20, position="Outside Hitter",       skill_level="Intermediate", email="hala.r@email.com",    phone="555-1301", emergency_name="Chadi Rizk",      emergency_phone="555-1302", attendance=0.74, performance=70, skill_serving=72, skill_passing=75, skill_setting=60, skill_blocking=65, skill_attacking=78),
            dict(name="Sami Aziz",       age=23, position="Setter",               skill_level="Intermediate", email="sami.a@email.com",    phone="555-1401", emergency_name="Dina Aziz",       emergency_phone="555-1402", attendance=0.82, performance=76, skill_serving=74, skill_passing=77, skill_setting=84, skill_blocking=60, skill_attacking=66),
            dict(name="Rola Hamdan",     age=19, position="Outside Hitter",       skill_level="Advanced",     email="rola.h@email.com",    phone="555-1501", emergency_name="Georges Hamdan",  emergency_phone="555-1502", attendance=0.91, performance=83, skill_serving=80, skill_passing=82, skill_setting=65, skill_blocking=74, skill_attacking=89),
            dict(name="Charbel Frem",    age=27, position="Middle Blocker",       skill_level="Advanced",     email="charbel.f@email.com", phone="555-1601", emergency_name="Marie Frem",      emergency_phone="555-1602", attendance=0.86, performance=81, skill_serving=73, skill_passing=68, skill_setting=58, skill_blocking=92, skill_attacking=84),
            dict(name="Dana Sleiman",    age=22, position="Libero",               skill_level="Advanced",     email="dana.s@email.com",    phone="555-1701", emergency_name="Paul Sleiman",    emergency_phone="555-1702", attendance=0.94, performance=88, skill_serving=77, skill_passing=94, skill_setting=68, skill_blocking=55, skill_attacking=62),
            dict(name="Elie Moawad",     age=24, position="Opposite",             skill_level="Elite",        email="elie.m@email.com",    phone="555-1801", emergency_name="Rita Moawad",     emergency_phone="555-1802", attendance=0.90, performance=92, skill_serving=91, skill_passing=72, skill_setting=63, skill_blocking=87, skill_attacking=96),
            dict(name="Joelle Bou",      age=21, position="Defensive Specialist", skill_level="Intermediate", email="joelle.b@email.com",  phone="555-1901", emergency_name="Tony Bou",        emergency_phone="555-1902", attendance=0.77, performance=73, skill_serving=70, skill_passing=86, skill_setting=64, skill_blocking=58, skill_attacking=62),
            dict(name="Marwan Saad",     age=25, position="Outside Hitter",       skill_level="Elite",        email="marwan.s@email.com",  phone="555-2001", emergency_name="Nada Saad",       emergency_phone="555-2002", attendance=0.97, performance=94, skill_serving=88, skill_passing=86, skill_setting=70, skill_blocking=80, skill_attacking=97),
            dict(name="Tala Habib",      age=18, position="Setter",               skill_level="Beginner",     email="tala.h@email.com",    phone="555-2101", emergency_name="Rami Habib",      emergency_phone="555-2102", attendance=0.70, performance=62, skill_serving=60, skill_passing=65, skill_setting=70, skill_blocking=50, skill_attacking=55),
            dict(name="Nour Gemayel",    age=23, position="Middle Blocker",       skill_level="Advanced",     email="nour.g@email.com",    phone="555-2201", emergency_name="Elias Gemayel",   emergency_phone="555-2202", attendance=0.83, performance=79, skill_serving=71, skill_passing=69, skill_setting=57, skill_blocking=89, skill_attacking=82),
        ]

        events_data = [
            dict(name="Championship Match vs. Hawks", type="Match",      date="2026-02-20", time="18:00", location="Main Arena",     notes="Final match of the season"),
            dict(name="Weekly Team Training",         type="Training",   date="2026-02-17", time="16:00", location="Training Hall",  notes="Focus on blocking techniques"),
            dict(name="Regional Tournament",          type="Tournament", date="2026-02-25", time="09:00", location="Sports Complex", notes="All day event - bring snacks"),
        ]

        players = [Player.objects.create(**p) for p in players_data]
        events  = [Event.objects.create(**e)  for e in events_data]

        # Initialize all players as available for all events
        for player in players:
            for event in events:
                Availability.objects.create(player=player, event=event, available=True)

        self.stdout.write(self.style.SUCCESS(
            f'Seeded {len(players)} players, {len(events)} events, '
            f'{len(players) * len(events)} availability records.'
        ))
