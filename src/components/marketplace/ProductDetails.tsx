import { useTranslation } from 'react-i18next';
import { formatFarmerDate } from '@/lib/dateFormat';
import { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Heart, ShoppingCart, Star, MapPin, MessageCircle, Share2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { cn } from '@/lib/utils';

interface ProductDetailsProps {
  productId: string;
  onClose: () => void;
  onAddToCart: (productId: string, quantity: number) => void;
  isInWishlist: boolean;
  onToggleWishlist: (productId: string) => void;
}

export function ProductDetails({
  productId,
  onClose,
  onAddToCart,
  isInWishlist,
  onToggleWishlist
}: ProductDetailsProps) {
  const { t, i18n } = useTranslation();
  const [product, setProduct] = useState<any>(null);
  const [quantity, setQuantity] = useState(1);
  const [selectedImage, setSelectedImage] = useState(0);
  const [reviews, setReviews] = useState<any[]>([]);

  useEffect(() => {
    fetchProductDetails();
    fetchReviews();
  }, [productId]);

  const fetchProductDetails = async () => {
    const { data } = await supabase
      .from('marketplace_products')
      .select(`
        *,
        seller:farmers!marketplace_products_seller_id_fkey(
          id, name, store_name, seller_rating, seller_verified, store_description
        ),
        category:marketplace_categories(name, icon)
      `)
      .eq('id', productId)
      .single();

    if (data) {
      setProduct(data);
    }
  };

  const fetchReviews = async () => {
    const { data } = await supabase
      .from('product_reviews')
      .select('*, buyer:buyer_id(name)')
      .eq('product_id', productId)
      .order('created_at', { ascending: false })
      .limit(10);

    if (data) {
      setReviews(data);
    }
  };

  if (!product) return null;

  return (
    <Dialog open={true} onOpenChange={onClose}>
      <DialogContent className="max-w-4xl p-0">
        <div className="grid md:grid-cols-2">
          <div className="space-y-3 p-4 pb-0 md:pb-4">
            <div className="aspect-[4/3] overflow-hidden rounded-2xl bg-muted md:aspect-square">
              {product.images?.[selectedImage] ? (
                <img
                  src={product.images[selectedImage]}
                  alt={product.name}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center">
                  <ShoppingCart className="w-16 h-16 text-muted-foreground" />
                </div>
              )}
            </div>
            
            {product.images?.length > 1 && (
              <div className="flex flex-wrap gap-2">
                {product.images.map((image: string, index: number) => (
                  <button
                    key={index}
                    onClick={() => setSelectedImage(index)}
                    className={cn(
                      "w-14 h-14 rounded-2xl overflow-hidden border-2",
                      selectedImage === index ? "border-primary" : "border-transparent"
                    )}
                  >
                    <img src={image} alt="" className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>

          <ScrollArea>
            <div className="space-y-4 p-4">
              <div>
                <div className="flex items-start justify-between mb-2">
                  <h2 className="text-2xl font-bold">{product.name}</h2>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => onToggleWishlist(productId)}
                  >
                    <Heart
                      className={cn(
                        "w-5 h-5",
                        isInWishlist && "fill-destructive text-destructive"
                      )}
                    />
                  </Button>
                </div>
                
                {product.category && (
                  <Badge variant="secondary" className="mb-2">
                    {product.category.icon} {product.category.name}
                  </Badge>
                )}
                
                <div className="flex items-baseline gap-2 mt-3">
                  {product.discount_price ? (
                    <>
                      <span className="text-2xl font-bold">₹{product.discount_price}</span>
                      <span className="text-lg text-muted-foreground line-through">
                        ₹{product.price}
                      </span>
                    </>
                  ) : (
                    <span className="text-2xl font-bold">₹{product.price}</span>
                  )}
                  <span className="text-muted-foreground">/{product.unit}</span>
                </div>
              </div>

              <Tabs defaultValue="details" className="w-full">
                <TabsList className="grid h-auto w-full grid-cols-3 rounded-2xl">
                  <TabsTrigger value="details" className="min-h-11 min-w-0 whitespace-normal rounded-2xl px-1 leading-tight">{t('market.ui.details')}</TabsTrigger>
                  <TabsTrigger value="seller" className="min-h-11 min-w-0 whitespace-normal rounded-2xl px-1 leading-tight">{t('market.product.seller')}</TabsTrigger>
                  <TabsTrigger value="reviews" className="min-h-11 min-w-0 whitespace-normal rounded-2xl px-1 leading-tight">{t('market.product.reviews')}</TabsTrigger>
                </TabsList>
                
                <TabsContent value="details" className="space-y-4">
                  <div>
                    <h3 className="font-semibold mb-2">{t('market.product.description')}</h3>
                    <p className="text-muted-foreground">
                      {product.description || t('market.ui.no_description')}
                    </p>
                  </div>
                  
                  {product.specifications && Object.keys(product.specifications).length > 0 && (
                    <div>
                      <h3 className="font-semibold mb-2">{t('market.ui.specifications')}</h3>
                      <dl className="space-y-1">
                        {Object.entries(product.specifications).map(([key, value]) => (
                          <div key={key} className="flex justify-between py-1 border-b">
                            <dt className="text-muted-foreground">{key}</dt>
                            <dd className="font-medium">{String(value)}</dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                  )}
                </TabsContent>
                
                <TabsContent value="seller" className="space-y-4">
                  {product.seller && (
                    <>
                      <div>
                        <h3 className="font-semibold text-lg">
                          {product.seller.store_name || product.seller.name}
                        </h3>
                        {product.seller.seller_rating && product.seller.seller_rating > 0 && (
                          <div className="flex items-center gap-2 mt-1">
                            <div className="flex items-center">
                              <Star className="w-4 h-4 fill-warning text-warning" />
                              <span className="ml-1">{product.seller.seller_rating.toFixed(1)}</span>
                            </div>
                            {product.seller.seller_verified && (
                              <Badge variant="secondary">{t('market.ui.verified_seller')}</Badge>
                            )}
                          </div>
                        )}
                      </div>
                      
                      {product.seller.store_description && (
                        <p className="text-muted-foreground">
                          {product.seller.store_description}
                        </p>
                      )}
                      
                      <Button variant="outline" className="w-full">
                        <MessageCircle className="w-4 h-4 mr-2" />
                        {t('market.ui.contact_seller')}
                      </Button>
                    </>
                  )}
                </TabsContent>
                
                <TabsContent value="reviews" className="space-y-4">
                  {reviews.length > 0 ? (
                    reviews.map((review) => (
                      <div key={review.id} className="border-b pb-3">
                        <div className="flex items-center gap-2 mb-1">
                          <div className="flex">
                            {[...Array(5)].map((_, i) => (
                              <Star
                                key={i}
                                className={cn(
                                  "w-3 h-3",
                                  i < review.rating
                                    ? "fill-warning text-warning"
                                    : "text-muted-foreground"
                                )}
                              />
                            ))}
                          </div>
                          <span className="text-sm text-muted-foreground">
                            {formatFarmerDate(new Date(review.created_at), i18n.language)}
                          </span>
                        </div>
                        <p className="text-sm">{review.comment}</p>
                      </div>
                    ))
                  ) : (
                    <p className="text-center text-muted-foreground">{t('market.ui.no_reviews')}</p>
                  )}
                </TabsContent>
              </Tabs>

              <div className="space-y-3 pt-4">
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    className="h-11 w-11 rounded-full p-0 text-lg"
                    aria-label={t('market.ui.less')}
                    onClick={() => setQuantity(Math.max(1, quantity - 1))}
                  >
                    −
                  </Button>
                  <span className="w-12 text-center font-semibold">{quantity}</span>
                  <Button
                    variant="outline"
                    className="h-11 w-11 rounded-full p-0 text-lg"
                    aria-label={t('market.ui.more')}
                    onClick={() => setQuantity(quantity + 1)}
                  >
                    +
                  </Button>
                  <span className="text-sm text-muted-foreground ml-2">
                    {product.unit}
                  </span>
                </div>
                
                <Button
                  className="h-12 w-full rounded-full text-base font-semibold"
                  onClick={() => {
                    onAddToCart(productId, quantity);
                    onClose();
                  }}
                >
                  <ShoppingCart className="w-5 h-5 mr-2" />
                  {t('market.product.add_to_cart')}
                </Button>
              </div>
            </div>
          </ScrollArea>
        </div>
      </DialogContent>
    </Dialog>
  );
}