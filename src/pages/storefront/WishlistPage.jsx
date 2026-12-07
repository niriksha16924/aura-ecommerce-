import { Link, useNavigate } from 'react-router-dom';
import { Heart } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useStorefront } from '../../context/StorefrontContext';
import { ProductCard } from '../../components/storefront/ProductCard';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/StateViews';

export function WishlistPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { wishlistItems } = useStorefront();

  if (!user) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center sm:px-6">
        <Heart className="mx-auto h-12 w-12 text-aura-burgundy" aria-hidden="true" />
        <h1 className="mt-4 font-serif text-3xl font-semibold text-aura-charcoal">
          Save Your Favourite Pieces
        </h1>
        <p className="mt-2 text-sm text-aura-muted">
          Sign in to your AURA account to sync your wishlist across sessions.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Button onClick={() => navigate('/login', { state: { from: '/wishlist' } })}>
            Sign In
          </Button>
          <Button variant="secondary" onClick={() => navigate('/shop')}>
            Browse Shop
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-10">
      <div className="flex items-center justify-between border-b border-aura-border pb-5">
        <div>
          <h1 className="font-serif text-3xl font-semibold text-aura-charcoal">Saved Wishlist</h1>
          <p className="mt-1 text-sm text-aura-muted">
            {wishlistItems.length} saved piece{wishlistItems.length === 1 ? '' : 's'}
          </p>
        </div>
        <Link to="/shop" className="text-sm font-semibold text-aura-burgundy hover:underline">
          Continue Shopping
        </Link>
      </div>

      {wishlistItems.length === 0 ? (
        <div className="mt-10">
          <EmptyState
            title="Your wishlist is empty"
            message="Tap the heart icon on any décor piece to save it here."
            action={<Button onClick={() => navigate('/shop')}>Explore Catalogue</Button>}
          />
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-2 gap-4 sm:gap-6 md:grid-cols-3 lg:grid-cols-4">
          {wishlistItems.map((item) => (
            <ProductCard key={item.id} product={item.product} />
          ))}
        </div>
      )}
    </div>
  );
}
