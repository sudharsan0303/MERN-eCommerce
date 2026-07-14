import React, { useState } from 'react';

import { Row, Col } from 'react-bootstrap';
import { useGetProductsQuery } from '../slices/productsApiSlice';
import { useSelector } from 'react-redux';

import Product from '../components/Product';
import Loader from '../components/Loader';
import Message from '../components/Message';
import Paginate from '../components/Paginate';
import ProductCarousel from '../components/ProductCarousel';
import ServerError from '../components/ServerError';
import Meta from '../components/Meta';

const ITEMS_PER_PAGE = 4;

const HomePage = () => {
  const [currentPage, setCurrentPage] = useState(1);
  const { search } = useSelector(state => state.search);

  const limit = ITEMS_PER_PAGE;
  const skip = (currentPage - 1) * limit;

  const { data, isLoading, error } = useGetProductsQuery({
    limit,
    skip,
    search
  });

  const total = data?.total || 0;
  const totalPage = Math.ceil(total / limit);

  const pageHandler = pageNum => {
    if (pageNum >= 1 && pageNum <= totalPage && pageNum !== currentPage) {
      setCurrentPage(pageNum);
    }
  };

  return (
    <>
      {isLoading ? (
        <Loader />
      ) : error ? (
        <Message variant='danger'>
          {error?.data?.message || error.error}
        </Message>
      ) : (
        <>
          {!search && <ProductCarousel />}
          <Meta />
          <h1>Latest Products</h1>
          <Row>
            {data.products.map(product => (
              <Col key={product._id} sm={12} md={6} lg={4} xl={3}>
                <Product product={product} />
              </Col>
            ))}
          </Row>
          {totalPage > 1 && !search && (
            <Paginate
              currentPage={currentPage}
              totalPage={totalPage}
              pageHandler={pageHandler}
            />
          )}
        </>
      )}
    </>
  );
};

export default HomePage;
