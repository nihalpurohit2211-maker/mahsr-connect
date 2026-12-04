import Search from './Search';

export default function Home({ navigate }: { navigate: (to: string) => void }) {
  return <Search navigate={navigate} />;
}
