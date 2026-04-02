import {
  Achievement,
  ActivityItem,
  BuddyPost,
  ChartPoint,
  MapMarker,
  NotificationItem,
  Post,
  UserProfile,
} from '../types';

export const mockPosts: Post[] = [
  {
    id: '1',
    username: 'golden_buddy',
    userAvatar:
      'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=100&h=100&fit=crop',
    petName: 'Buddy',
    image:
      'https://images.unsplash.com/photo-1734966213753-1b361564bab4?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxnb2xkZW4lMjByZXRyaWV2ZXIlMjBkb2clMjBwb3J0cmFpdHxlbnwxfHx8fDE3Njk2ODg5NTV8MA&ixlib=rb-4.1.0&q=80&w=1080',
    caption: 'Buddy enjoying the sunshine today! 🌞 #GoldenRetriever #HappyDog',
    likes: 342,
    comments: 28,
    timestamp: '2h ago',
  },
  {
    id: '2',
    username: 'whiskers_mom',
    userAvatar:
      'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=100&h=100&fit=crop',
    petName: 'Whiskers',
    image:
      'https://images.unsplash.com/photo-1622070338539-f86345f216e5?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHx0YWJieSUyMGNhdCUyMGN1dGV8ZW58MXx8fHwxNzY5NzMwNDUxfDA&ixlib=rb-4.1.0&q=80&w=1080',
    caption: 'Look at those eyes! 😻 Whiskers wants treats again',
    likes: 256,
    comments: 15,
    timestamp: '4h ago',
  },
  {
    id: '3',
    username: 'corgi_adventures',
    userAvatar:
      'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=100&h=100&fit=crop',
    petName: 'Mochi',
    image:
      'https://images.unsplash.com/photo-1654995159231-91401633f72e?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxjb3JnaSUyMGRvZyUyMGhhcHB5fGVufDF8fHx8MTc2OTc4NDMyMHww&ixlib=rb-4.1.0&q=80&w=1080',
    caption: "Mochi's smile makes my day! 🐕 Who else has a corgi?",
    likes: 489,
    comments: 42,
    timestamp: '8h ago',
  },
  {
    id: '4',
    username: 'beagle_bailey',
    userAvatar:
      'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&h=100&fit=crop',
    petName: 'Bailey',
    image:
      'https://images.unsplash.com/photo-1715033777082-86139553c35a?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxiZWFnbGUlMjBwdXBweSUyMHBsYXlpbmd8ZW58MXx8fHwxNzY5ODE1Njg3fDA&ixlib=rb-4.1.0&q=80&w=1080',
    caption:
      "Playtime is the best time! Bailey can't get enough of her toys 🎾",
    likes: 378,
    comments: 31,
    timestamp: '12h ago',
  },
  {
    id: '5',
    username: 'fluffy_snowball',
    userAvatar:
      'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=100&h=100&fit=crop',
    petName: 'Snowball',
    image:
      'https://images.unsplash.com/photo-1735618603118-89e26b0dcf6e?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxwZXJzaWFuJTIwY2F0JTIwd2hpdGV8ZW58MXx8fHwxNzY5NzE3OTc1fDA&ixlib=rb-4.1.0&q=80&w=1080',
    caption: 'Snowball living up to her name! So fluffy ☁️ #PersianCat',
    likes: 512,
    comments: 36,
    timestamp: '1d ago',
  },
  {
    id: '6',
    username: 'husky_luna',
    userAvatar:
      'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=100&h=100&fit=crop',
    petName: 'Luna',
    image:
      'https://images.unsplash.com/photo-1641545410511-68cddb5a630d?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxodXNreSUyMGRvZyUyMHNub3d8ZW58MXx8fHwxNzY5ODE1Njg4fDA&ixlib=rb-4.1.0&q=80&w=1080',
    caption: 'Luna in her element! Snow days are her favorite ❄️ #HuskyLife',
    likes: 623,
    comments: 47,
    timestamp: '1d ago',
  },
];

export const currentUser: UserProfile = {
  username: 'my_pet_diary',
  avatar:
    'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=100&h=100&fit=crop',
  bio: '🐾 Pet lover & photographer | Sharing moments with my furry friends',
  posts: 24,
  followers: 1248,
  following: 856,
  education: {
    degree: 'B.S. in Computer Science',
    school: 'University of California, Berkeley',
    year: '2020',
  },
  occupation: {
    title: 'Software Engineer',
    company: 'Tech Company Inc.',
  },
  pets: [
    {
      id: '1',
      name: 'Max',
      breed: 'Golden Retriever',
      age: '3 years',
      image:
        'https://images.unsplash.com/photo-1734966213753-1b361564bab4?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxnb2xkZW4lMjByZXRyaWV2ZXIlMjBkb2clMjBwb3J0cmFpdHxlbnwxfHx8fDE3Njk2ODg5NTV8MA&ixlib=rb-4.1.0&q=80&w=300',
      bio: 'Loves fetch and long walks in the park. Best friend ever! 🐕',
    },
    {
      id: '2',
      name: 'Luna',
      breed: 'Siberian Husky',
      age: '2 years',
      image:
        'https://images.unsplash.com/photo-1641545410511-68cddb5a630d?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxodXNreSUyMGRvZyUyMHNub3d8ZW58MXx8fHwxNzY5ODE1Njg4fDA&ixlib=rb-4.1.0&q=80&w=300',
      bio: 'Energetic snow lover. Always ready for an adventure! ❄️',
    },
  ],
};

const profileDirectory: Record<string, UserProfile> = {
  golden_buddy: {
    username: 'golden_buddy',
    avatar:
      'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=100&h=100&fit=crop',
    bio: '🐕 Proud golden retriever dad | Adventure lover | San Francisco',
    posts: 89,
    followers: 2456,
    following: 342,
    education: {
      degree: 'B.A. in Environmental Science',
      school: 'UC Santa Cruz',
      year: '2018',
    },
    occupation: {
      title: 'Park Ranger',
      company: 'Golden Gate National Recreation Area',
    },
    pets: [
      {
        id: '1',
        name: 'Buddy',
        breed: 'Golden Retriever',
        age: '4 years',
        image:
          'https://images.unsplash.com/photo-1734966213753-1b361564bab4?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxnb2xkZW4lMjByZXRyaWV2ZXIlMjBkb2clMjBwb3J0cmFpdHxlbnwxfHx8fDE3Njk2ODg5NTV8MA&ixlib=rb-4.1.0&q=80&w=300',
        bio: "The happiest golden retriever you'll ever meet! Loves swimming and making new friends. 🌊",
      },
    ],
  },
  whiskers_mom: {
    username: 'whiskers_mom',
    avatar:
      'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=100&h=100&fit=crop',
    bio: '🐱 Cat mom to the sweetest tabby | Coffee & cuddles | Portland, OR',
    posts: 156,
    followers: 3821,
    following: 512,
    education: {
      degree: 'M.F.A. in Creative Writing',
      school: 'Portland State University',
      year: '2020',
    },
    occupation: {
      title: 'Freelance Writer',
      company: 'Self-Employed',
    },
    pets: [
      {
        id: '1',
        name: 'Whiskers',
        breed: 'Tabby Cat',
        age: '5 years',
        image:
          'https://images.unsplash.com/photo-1622070338539-f86345f216e5?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHx0YWJieSUyMGNhdCUyMGN1dGV8ZW58MXx8fHwxNzY5NzMwNDUxfDA&ixlib=rb-4.1.0&q=80&w=300',
        bio: 'Queen of the house. Loves naps, treats, and judging humans. 👑',
      },
    ],
  },
  corgi_adventures: {
    username: 'corgi_adventures',
    avatar:
      'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=100&h=100&fit=crop',
    bio: '🎾 Corgi parent | Hiking enthusiast | Capturing cute moments',
    posts: 234,
    followers: 5643,
    following: 892,
    education: {
      degree: 'B.S. in Photography',
      school: 'Rochester Institute of Technology',
      year: '2019',
    },
    occupation: {
      title: 'Wildlife Photographer',
      company: 'National Geographic',
    },
    pets: [
      {
        id: '1',
        name: 'Mochi',
        breed: 'Pembroke Welsh Corgi',
        age: '3 years',
        image:
          'https://images.unsplash.com/photo-1654995159231-91401633f72e?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxjb3JnaSUyMGRvZyUyMGhhcHB5fGVufDF8fHx8MTc2OTc4NDMyMHww&ixlib=rb-4.1.0&q=80&w=300',
        bio: 'Short legs, big personality! Professional treat inspector and adventure buddy. 🥾',
      },
    ],
  },
  beagle_bailey: {
    username: 'beagle_bailey',
    avatar:
      'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&h=100&fit=crop',
    bio: '🐶 Beagle enthusiast | Dog trainer | Sharing training tips',
    posts: 178,
    followers: 4123,
    following: 634,
    education: {
      degree: 'Certified Dog Trainer',
      school: 'Karen Pryor Academy',
      year: '2021',
    },
    occupation: {
      title: 'Professional Dog Trainer',
      company: 'Happy Paws Training Center',
    },
    pets: [
      {
        id: '1',
        name: 'Bailey',
        breed: 'Beagle',
        age: '2 years',
        image:
          'https://images.unsplash.com/photo-1715033777082-86139553c35a?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxiZWFnbGUlMjBwdXBweSUyMHBsYXlpbmd8ZW58MXx8fHwxNzY5ODE1Njg3fDA&ixlib=rb-4.1.0&q=80&w=300',
        bio: 'Playful beagle with endless energy! Loves toys, treats, and belly rubs. 🎾',
      },
    ],
  },
  fluffy_snowball: {
    username: 'fluffy_snowball',
    avatar:
      'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=100&h=100&fit=crop',
    bio: '☁️ Persian cat guardian | Fluffy cloud enthusiast | NYC',
    posts: 267,
    followers: 6892,
    following: 423,
    education: {
      degree: 'MBA',
      school: 'Columbia Business School',
      year: '2017',
    },
    occupation: {
      title: 'Marketing Director',
      company: 'Luxury Pet Brands Inc.',
    },
    pets: [
      {
        id: '1',
        name: 'Snowball',
        breed: 'Persian Cat',
        age: '4 years',
        image:
          'https://images.unsplash.com/photo-1735618603118-89e26b0dcf6e?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxwZXJzaWFuJTIwY2F0JTIwd2hpdGV8ZW58MXx8fHwxNzY5NzE3OTc1fDA&ixlib=rb-4.1.0&q=80&w=300',
        bio: "The fluffiest cloud you've ever seen. Enjoys grooming sessions and being adored. ✨",
      },
    ],
  },
  husky_luna: {
    username: 'husky_luna',
    avatar:
      'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=100&h=100&fit=crop',
    bio: '❄️ Husky mom | Winter lover | Adventure photographer',
    posts: 312,
    followers: 8234,
    following: 1156,
    education: {
      degree: 'B.F.A. in Photography',
      school: 'University of Alaska Anchorage',
      year: '2016',
    },
    occupation: {
      title: 'Outdoor Adventure Photographer',
      company: 'Mountain & Trail Magazine',
    },
    pets: [
      {
        id: '1',
        name: 'Luna',
        breed: 'Siberian Husky',
        age: '3 years',
        image:
          'https://images.unsplash.com/photo-1641545410511-68cddb5a630d?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxodXNreSUyMGRvZyUyMHNub3d8ZW58MXx8fHwxNzY5ODE1Njg4fDA&ixlib=rb-4.1.0&q=80&w=300',
        bio: 'Born for the snow! Vocal husky who loves outdoor adventures and howling at sirens. 🐺',
      },
    ],
  },
};

export const getProfileData = (username: string): UserProfile =>
  profileDirectory[username] || {
    username,
    avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=100&h=100&fit=crop',
    bio: '🐾 Pet lover',
    posts: 42,
    followers: 1234,
    following: 567,
    pets: [],
  };

export const notifications: NotificationItem[] = [
  {
    id: '1',
    type: 'like',
    username: 'sarah_paws',
    userAvatar:
      'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=100&h=100&fit=crop',
    message: 'liked your post',
    timestamp: '2h ago',
    postImage:
      'https://images.unsplash.com/photo-1734966213753-1b361564bab4?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxnb2xkZW4lMjByZXRyaWV2ZXIlMjBkb2clMjBwb3J0cmFpdHxlbnwxfHx8fDE3Njk2ODg5NTV8MA&ixlib=rb-4.1.0&q=80&w=100',
  },
  {
    id: '2',
    type: 'comment',
    username: 'max_the_corgi',
    userAvatar:
      'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=100&h=100&fit=crop',
    message: 'commented: "So adorable! 🐾"',
    timestamp: '5h ago',
    postImage:
      'https://images.unsplash.com/photo-1622070338539-f86345f216e5?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHx0YWJieSUyMGNhdCUyMGN1dGV8ZW58MXx8fHwxNzY5NzMwNDUxfDA&ixlib=rb-4.1.0&q=80&w=100',
  },
  {
    id: '3',
    type: 'follow',
    username: 'bella_beagle',
    userAvatar:
      'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&h=100&fit=crop',
    message: 'started following you',
    timestamp: '1d ago',
  },
  {
    id: '4',
    type: 'like',
    username: 'charlie_husky',
    userAvatar:
      'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=100&h=100&fit=crop',
    message: 'liked your post',
    timestamp: '2d ago',
    postImage:
      'https://images.unsplash.com/photo-1654995159231-91401633f72e?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxjb3JnaSUyMGRvZyUyMGhhcHB5fGVufDF8fHx8MTc2OTc4NDMyMHww&ixlib=rb-4.1.0&q=80&w=100',
  },
];

export const buddyPosts: BuddyPost[] = [
  {
    id: '1',
    username: 'sarah_and_max',
    userAvatar:
      'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=100&h=100&fit=crop',
    petName: 'Max',
    petBreed: 'Golden Retriever',
    petSize: 'Large',
    location: 'Central Park, NY',
    time: '7:00 AM',
    date: 'Tomorrow',
    message: 'Looking for a morning walking buddy! Max is super friendly and loves to play.',
    distance: '0.5 mi away',
    posted: '2h ago',
    pace: 'Moderate',
  },
  {
    id: '2',
    username: 'charlie_owner',
    userAvatar:
      'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=100&h=100&fit=crop',
    petName: 'Charlie',
    petBreed: 'Beagle',
    petSize: 'Medium',
    location: 'Riverside Park',
    time: '6:00 PM',
    date: 'Today',
    message: 'Evening walk at the riverside! Charlie is great with other dogs.',
    distance: '1.2 mi away',
    posted: '5h ago',
    pace: 'Casual',
  },
  {
    id: '3',
    username: 'luna_husky',
    userAvatar:
      'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=100&h=100&fit=crop',
    petName: 'Luna',
    petBreed: 'Siberian Husky',
    petSize: 'Large',
    location: 'Dog Beach',
    time: '5:30 PM',
    date: 'Saturday',
    message: 'Weekend beach walk! Luna loves running on the sand.',
    distance: '2.8 mi away',
    posted: '1d ago',
    pace: 'Fast',
  },
];

export const activities: ActivityItem[] = [
  {
    id: '1',
    title: 'Sunday Morning Dog Playdate',
    type: 'Playdate',
    organizer: 'jessica_paws',
    organizerAvatar:
      'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=100&h=100&fit=crop',
    date: 'This Sunday',
    time: '10:00 AM',
    location: 'Central Dog Park',
    description: 'Bringing all the pups together for some fun! Off-leash area reserved.',
    maxParticipants: 15,
    currentParticipants: 8,
    petRequirement: 'Friendly dogs',
    distance: '0.8 mi',
  },
  {
    id: '2',
    title: 'Pet-Friendly Brunch Meetup',
    type: 'Cafe',
    organizer: 'mike_and_buddy',
    organizerAvatar:
      'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=100&h=100&fit=crop',
    date: 'Saturday',
    time: '11:30 AM',
    location: 'Bark & Brew Cafe',
    description: 'Brunch with our furry friends! The cafe has a pet-friendly patio.',
    maxParticipants: 10,
    currentParticipants: 6,
    petRequirement: 'All pets',
    distance: '1.2 mi',
  },
  {
    id: '3',
    title: 'Beach Walk & Swim',
    type: 'Beach',
    organizer: 'ocean_lover_labs',
    organizerAvatar:
      'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=100&h=100&fit=crop',
    date: 'Next Saturday',
    time: '3:00 PM',
    location: 'Dog Beach North',
    description: 'Let your water-loving pups run free on the beach! Bring towels.',
    maxParticipants: 20,
    currentParticipants: 12,
    petRequirement: 'Dogs only',
    distance: '3.5 mi',
  },
  {
    id: '4',
    title: 'Puppy Training Circle',
    type: 'Training',
    organizer: 'trainer_sarah',
    organizerAvatar:
      'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&h=100&fit=crop',
    date: 'Friday',
    time: '6:00 PM',
    location: 'Community Center',
    description: 'Free puppy socialization and basic training session. All levels welcome!',
    maxParticipants: 12,
    currentParticipants: 9,
    petRequirement: 'Puppies under 1 year',
    distance: '2.1 mi',
  },
];

export const mapMarkers: MapMarker[] = [
  {
    id: '1',
    name: 'Bark & Brew Cafe',
    type: 'restaurant',
    lat: 40.7589,
    lng: -73.9851,
    rating: 4.8,
    reviews: 234,
    distance: '0.3 mi',
    description: 'Dog-friendly cafe with outdoor seating and water bowls',
    facilities: ['Outdoor Seating', 'Water Bowls', 'Treats Available'],
  },
  {
    id: '2',
    name: 'Central Bark Park',
    type: 'park',
    lat: 40.7829,
    lng: -73.9654,
    rating: 4.9,
    reviews: 567,
    distance: '0.5 mi',
    description: 'Large off-leash dog park with separate areas for small and large dogs',
    facilities: ['Off-Leash Area', 'Water Fountains', 'Waste Stations', 'Agility Equipment'],
  },
  {
    id: '3',
    name: 'Pet Palace Hotel',
    type: 'hotel',
    lat: 40.7489,
    lng: -73.968,
    rating: 4.6,
    reviews: 189,
    distance: '1.2 mi',
    description: 'Luxury pet-friendly hotel with pet sitting services',
    facilities: ['Pet Sitting', 'Dog Beds', 'Welcome Treats'],
  },
  {
    id: '4',
    name: 'Riverside Water Station',
    type: 'water',
    lat: 40.7729,
    lng: -73.9851,
    rating: 4.5,
    reviews: 89,
    distance: '0.8 mi',
    description: 'Public water fountain for dogs along the riverside trail',
    facilities: ['Water Fountain', 'Waste Bags', 'Shade'],
  },
  {
    id: '5',
    name: 'WARNING: Toxic Plants',
    type: 'warning',
    lat: 40.7629,
    lng: -73.9751,
    rating: 0,
    reviews: 45,
    distance: '0.6 mi',
    description: 'Area contains toxic plants dangerous to dogs. Keep pets on leash.',
    facilities: [],
  },
];

export const weeklyDistanceData: ChartPoint[] = [
  { label: 'Mon', value: 2.4 },
  { label: 'Tue', value: 3.1 },
  { label: 'Wed', value: 1.8 },
  { label: 'Thu', value: 4.2 },
  { label: 'Fri', value: 2.9 },
  { label: 'Sat', value: 5.3 },
  { label: 'Sun', value: 3.8 },
];

export const weeklyDurationData: ChartPoint[] = [
  { label: 'Mon', value: 35 },
  { label: 'Tue', value: 45 },
  { label: 'Wed', value: 28 },
  { label: 'Thu', value: 58 },
  { label: 'Fri', value: 42 },
  { label: 'Sat', value: 72 },
  { label: 'Sun', value: 51 },
];

export const monthlyDistanceData: ChartPoint[] = [
  { label: 'W1', value: 15.2 },
  { label: 'W2', value: 18.7 },
  { label: 'W3', value: 21.4 },
  { label: 'W4', value: 24.5 },
];

export const paceTrendData: ChartPoint[] = [
  { label: '0', value: 0 },
  { label: '5', value: 13.2 },
  { label: '10', value: 12.8 },
  { label: '15', value: 13.5 },
  { label: '20', value: 12.9 },
  { label: '25', value: 13.1 },
  { label: '30', value: 12.7 },
];

export const walkingAchievements: Achievement[] = [
  {
    id: 1,
    name: 'First Steps',
    description: 'Complete your first walk',
    icon: '🎉',
    unlocked: true,
  },
  {
    id: 2,
    name: '10 Miles',
    description: 'Walk a total of 10 miles',
    icon: '🏃',
    unlocked: true,
    progress: 24.5,
    target: 10,
  },
  {
    id: 3,
    name: 'Week Warrior',
    description: 'Walk 7 days in a row',
    icon: '🔥',
    unlocked: true,
    progress: 7,
    target: 7,
  },
  {
    id: 4,
    name: 'Marathon',
    description: 'Walk 26.2 miles in one month',
    icon: '🏆',
    unlocked: false,
    progress: 24.5,
    target: 26.2,
  },
  {
    id: 5,
    name: '50 Miles',
    description: 'Walk a total of 50 miles',
    icon: '⭐',
    unlocked: false,
    progress: 24.5,
    target: 50,
  },
  {
    id: 6,
    name: 'Speed Demon',
    description: 'Maintain under 12 min/mile pace',
    icon: '⚡',
    unlocked: false,
    progress: 45,
    target: 100,
  },
  {
    id: 7,
    name: 'Century Club',
    description: 'Walk 100 total miles',
    icon: '💯',
    unlocked: false,
    progress: 24.5,
    target: 100,
  },
  {
    id: 8,
    name: 'Social Butterfly',
    description: 'Walk with 10 different buddies',
    icon: '🦋',
    unlocked: false,
    progress: 3,
    target: 10,
  },
];

export const badgeProgress = [
  { id: 1, name: '5km Club', icon: '🏃', distance: 5, unlocked: true },
  { id: 2, name: '10km Pro', icon: '⚡', distance: 10, unlocked: true },
  { id: 3, name: '50km Hero', icon: '⭐', distance: 50, unlocked: true },
  { id: 4, name: '100km Legend', icon: '🏆', distance: 100, unlocked: true },
  { id: 5, name: '200km Champion', icon: '👑', distance: 200, unlocked: false },
  { id: 6, name: '500km Master', icon: '💎', distance: 500, unlocked: false },
];
