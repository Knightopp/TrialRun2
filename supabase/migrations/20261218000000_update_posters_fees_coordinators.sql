-- Update official SRISHTI 2.7 posters, fees, prize pools, rules & coordinators
-- Single-day fest: January 8, 2027 (Total Prize Pool ₹37,000)

UPDATE public.events
SET
  name = 'CODERUSH',
  category = 'Coding & Debugging',
  date = '2027-01-08',
  venue = 'Computer Lab',
  registration_type = 'team',
  max_team_size = 2,
  registration_fee = 150,
  prize_pool = '5000',
  banner_url = '/assets/posters/coderush.jpg'
WHERE event_code = 'SRI27-CODE';

UPDATE public.events
SET
  name = 'HEIST & SEEK',
  category = 'Treasure Hunt',
  date = '2027-01-08',
  venue = 'College Campus',
  registration_type = 'team',
  max_team_size = 5,
  registration_fee = 250,
  prize_pool = '7000',
  banner_url = '/assets/posters/heist-and-seek.jpg'
WHERE event_code = 'SRI27-HUNT';

UPDATE public.events
SET
  name = 'INQUIZITIVE',
  category = 'Quiz Competition',
  date = '2027-01-08',
  venue = 'Seminar Hall',
  registration_type = 'team',
  max_team_size = 2,
  registration_fee = 100,
  prize_pool = '5000',
  banner_url = '/assets/posters/inquizitive.jpg'
WHERE event_code = 'SRI27-QUIZ';

UPDATE public.events
SET
  name = 'RELAY CODING',
  category = 'Coding',
  date = '2027-01-08',
  venue = 'Computer Lab',
  registration_type = 'team',
  max_team_size = 2,
  registration_fee = 150,
  prize_pool = '5000',
  banner_url = '/assets/posters/relay-coding.jpg'
WHERE event_code = 'SRI27-RELAY';

UPDATE public.events
SET
  name = 'TRACEBOT',
  category = 'Robotics',
  date = '2027-01-08',
  venue = 'CS Lab',
  registration_type = 'both',
  max_team_size = 4,
  registration_fee = 250,
  prize_pool = '15000',
  banner_url = '/assets/posters/tracebot.jpg',
  rules_image_url = '/assets/posters/tracebot-rules.jpg'
WHERE event_code IN ('SRI17-TRACE', 'SRI27-TRACE');
